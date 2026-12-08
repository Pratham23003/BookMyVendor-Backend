import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AccountStatus,
  BookingStatus,
  NotificationCategory,
  type CancellationPolicyType,
  VendorOperationalStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { reputationService } from '../reputation/reputation.service.js';
import { settlementsService } from '../settlements/settlements.service.js';
import { vendorsRepository } from '../vendors/vendors.repository.js';
import {
  computeCancellationRefund,
  computePaymentDeadline,
  computeVendorApprovalDeadline,
  DEFAULT_COMMISSION_RATE_BPS,
  generateBookingReference,
} from './bookings.policies.js';
import { bookingsRepository } from './bookings.repository.js';
import type {
  BookingReasonBody,
  ListBookingsQuery,
} from './bookings.validator.js';

const CANCELLABLE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING_APPROVAL,
  BookingStatus.AWAITING_PAYMENT,
  BookingStatus.CONFIRMED,
  BookingStatus.IN_PROGRESS,
];

function sanitizeBooking<
  T extends {
    vendor: {
      ownerId: string;
      owner: unknown;
      penalties: unknown;
      operationalStatus: unknown;
    } & Record<string, unknown>;
  },
>(booking: T) {
  const {
    ownerId: _ownerId,
    owner: _owner,
    penalties: _penalties,
    operationalStatus: _opStatus,
    ...publicVendor
  } = booking.vendor;

  return {
    ...booking,
    vendor: publicVendor,
  };
}

function formatPagination(page: number, limit: number, totalItems: number) {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1 && totalPages > 0,
  };
}

export const bookingsService = {
  async createBookingFromAcceptedQuotation(
    tx: Prisma.TransactionClient,
    params: {
      quotation: {
        id: string;
        enquiryId: string;
        vendorId: string;
        consumerId: string;
        revisionNumber: number;
        title: string;
        serviceRequirements: string;
        eventStartAt: Date;
        eventEndAt: Date | null;
        eventLocation: string;
        eventCity: string;
        eventState: string;
        subtotalMinor: number;
        discountMinor: number;
        totalAmountMinor: number;
        currency: string;
        requiredAdvanceMinor: number;
        remainingBalanceMinor: number;
        cancellationPolicy: CancellationPolicyType;
        termsAndConditions: string | null;
        items: Array<{
          title: string;
          description: string | null;
          quantity: number;
          unitPriceMinor: number;
          lineTotalMinor: number;
        }>;
      };
      acceptedAt: Date;
      acceptedById: string;
    }
  ) {
    const existing = await tx.booking.findUnique({
      where: { quotationId: params.quotation.id },
      select: { id: true },
    });
    if (existing) {
      throw ApiError.conflict(
        'A booking request already exists for this accepted quotation'
      );
    }

    const settings = await tx.platformSettings.findUnique({
      where: { id: 'default' },
      select: { commissionRateBps: true },
    });
    const commissionRateBps =
      settings?.commissionRateBps ?? DEFAULT_COMMISSION_RATE_BPS;

    const vendorApprovalDeadlineAt = computeVendorApprovalDeadline(
      params.acceptedAt,
      params.quotation.eventStartAt
    );

    const quotationSnapshot = {
      quotationId: params.quotation.id,
      revisionNumber: params.quotation.revisionNumber,
      title: params.quotation.title,
      serviceRequirements: params.quotation.serviceRequirements,
      termsAndConditions: params.quotation.termsAndConditions,
      cancellationPolicy: params.quotation.cancellationPolicy,
      subtotalMinor: params.quotation.subtotalMinor,
      discountMinor: params.quotation.discountMinor,
      totalAmountMinor: params.quotation.totalAmountMinor,
      requiredAdvanceMinor: params.quotation.requiredAdvanceMinor,
      remainingBalanceMinor: params.quotation.remainingBalanceMinor,
      currency: params.quotation.currency,
      commissionRateBps,
      items: params.quotation.items,
    };

    const booking = await tx.booking.create({
      data: {
        bookingReference: generateBookingReference(params.acceptedAt),
        enquiryId: params.quotation.enquiryId,
        quotationId: params.quotation.id,
        consumerId: params.quotation.consumerId,
        vendorId: params.quotation.vendorId,
        quotationSnapshot: quotationSnapshot as Prisma.InputJsonValue,
        serviceStartAt: params.quotation.eventStartAt,
        serviceEndAt: params.quotation.eventEndAt,
        eventLocation: params.quotation.eventLocation,
        eventCity: params.quotation.eventCity,
        eventState: params.quotation.eventState,
        totalAmountMinor: params.quotation.totalAmountMinor,
        requiredAdvanceMinor: params.quotation.requiredAdvanceMinor,
        remainingBalanceMinor: params.quotation.remainingBalanceMinor,
        currency: params.quotation.currency,
        commissionRateBps,
        cancellationPolicy: params.quotation.cancellationPolicy,
        status: BookingStatus.PENDING_APPROVAL,
        vendorApprovalDeadlineAt,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: BookingStatus.PENDING_APPROVAL,
            changedById: params.acceptedById,
            reason: 'Booking request created upon quotation acceptance',
          },
        },
      },
      select: {
        id: true,
        bookingReference: true,
        status: true,
        paymentStatus: true,
        vendorApprovalDeadlineAt: true,
        commissionRateBps: true,
      },
    });

    return booking;
  },

  async listConsumerBookings(consumerId: string, query: ListBookingsQuery) {
    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await bookingsRepository.listByConsumer(
      consumerId,
      {
        ...(query.status ? { status: query.status } : {}),
        skip,
        take: query.limit,
      }
    );

    const now = new Date();
    const refreshed = await Promise.all(
      items.map(async (b) => {
        const didExpire = await bookingsRepository.expireIfDue(b, now);
        if (didExpire) {
          const updated = await bookingsRepository.findById(b.id);
          return sanitizeBooking(updated ?? b);
        }
        return sanitizeBooking(b);
      })
    );

    return {
      items: refreshed,
      pagination: formatPagination(query.page, query.limit, totalItems),
    };
  },

  async listVendorBookings(ownerId: string, query: ListBookingsQuery) {
    const vendor = await vendorsRepository.findByOwnerId(ownerId);
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found');
    }

    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await bookingsRepository.listByVendor(
      vendor.id,
      {
        ...(query.status ? { status: query.status } : {}),
        skip,
        take: query.limit,
      }
    );

    const now = new Date();
    const refreshed = await Promise.all(
      items.map(async (b) => {
        const didExpire = await bookingsRepository.expireIfDue(b, now);
        if (didExpire) {
          const updated = await bookingsRepository.findById(b.id);
          return sanitizeBooking(updated ?? b);
        }
        return sanitizeBooking(b);
      })
    );

    return {
      items: refreshed,
      pagination: formatPagination(query.page, query.limit, totalItems),
    };
  },

  async getBookingById(userId: string, bookingId: string) {
    let booking = await bookingsRepository.findById(bookingId);
    if (!booking) {
      throw ApiError.notFound('Booking not found');
    }
    if (booking.consumerId !== userId && booking.vendor.ownerId !== userId) {
      throw ApiError.forbidden('You do not have access to this booking');
    }

    const didExpire = await bookingsRepository.expireIfDue(booking);
    if (didExpire) {
      booking = (await bookingsRepository.findById(bookingId))!;
    }

    return sanitizeBooking(booking);
  },

  async getBookingHistory(userId: string, bookingId: string) {
    await this.getBookingById(userId, bookingId);
    return bookingsRepository.findHistory(bookingId);
  },

  async approveBooking(vendorOwnerId: string, bookingId: string) {
    const approved = await prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the target vendor can approve this booking'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;
      const now = new Date();

      const didExpire = await bookingsRepository.expireIfDue(current, now, tx);
      if (didExpire) {
        throw ApiError.conflict(
          'Booking approval deadline has expired and cannot be approved'
        );
      }

      if (current.status !== BookingStatus.PENDING_APPROVAL) {
        throw ApiError.conflict(
          `Booking in status ${current.status} cannot be approved`
        );
      }

      if (
        current.vendor.operationalStatus !== VendorOperationalStatus.ACTIVE ||
        current.vendor.owner.status !== AccountStatus.ACTIVE ||
        current.vendor.penalties.length > 0
      ) {
        throw ApiError.forbidden(
          'Vendor is currently restricted from approving bookings'
        );
      }

      const paymentDeadlineAt = computePaymentDeadline(
        now,
        current.serviceStartAt
      );

      await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.AWAITING_PAYMENT,
          approvedAt: now,
          paymentDeadlineAt,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: BookingStatus.PENDING_APPROVAL,
          toStatus: BookingStatus.AWAITING_PAYMENT,
          changedById: vendorOwnerId,
          reason: 'Vendor approved booking; awaiting initial advance payment',
        },
      });

      return bookingsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    await notificationsService.notifyUserSafely({
      userId: approved!.consumerId,
      category: NotificationCategory.BOOKING,
      type: 'BOOKING_APPROVED',
      title: `Booking ${approved!.bookingReference} Approved`,
      body: 'The vendor approved your booking request. Please complete the advance payment before the deadline.',
      actionUrl: `/bookings/${approved!.id}`,
      entityType: 'Booking',
      entityId: approved!.id,
    });

    return sanitizeBooking(approved!);
  },

  async rejectBooking(
    vendorOwnerId: string,
    bookingId: string,
    body: BookingReasonBody
  ) {
    const rejected = await prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the target vendor can reject this booking'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;
      const now = new Date();

      const didExpire = await bookingsRepository.expireIfDue(current, now, tx);
      if (didExpire) {
        throw ApiError.conflict('Booking has already expired');
      }

      if (current.status !== BookingStatus.PENDING_APPROVAL) {
        throw ApiError.conflict(
          `Booking in status ${current.status} cannot be rejected`
        );
      }

      await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.REJECTED,
          rejectedAt: now,
          rejectionReason: body.reason ?? null,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: BookingStatus.PENDING_APPROVAL,
          toStatus: BookingStatus.REJECTED,
          changedById: vendorOwnerId,
          reason: body.reason ?? 'Vendor rejected booking request',
        },
      });

      return bookingsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    return sanitizeBooking(rejected!);
  },

  async cancelBooking(
    userId: string,
    bookingId: string,
    body: BookingReasonBody
  ) {
    const cancelled = await prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }

      const isConsumer = initial.consumerId === userId;
      const isVendorOwner = initial.vendor.ownerId === userId;
      if (!isConsumer && !isVendorOwner) {
        throw ApiError.forbidden('You do not have access to this booking');
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;
      const now = new Date();

      const didExpire = await bookingsRepository.expireIfDue(current, now, tx);
      if (didExpire) {
        throw ApiError.conflict('Booking has already expired');
      }

      if (!CANCELLABLE_BOOKING_STATUSES.includes(current.status)) {
        throw ApiError.conflict(
          `Booking in status ${current.status} cannot be cancelled`
        );
      }

      const initiatorRole = isConsumer ? 'CONSUMER' : 'VENDOR';
      const settings = await tx.platformSettings.findUnique({
        where: { id: 'default' },
        select: { lateCancellationRefundPct: true },
      });
      const netPaidMinor = Math.max(
        0,
        current.paidAmountMinor - current.refundedAmountMinor
      );
      const { refundPercentage, refundableAmountMinor } =
        computeCancellationRefund({
          policy: current.cancellationPolicy,
          initiatorRole,
          serviceStartAt: current.serviceStartAt,
          cancelledAt: now,
          netPaidMinor,
          ...(settings
            ? { lateCancellationRefundPct: settings.lateCancellationRefundPct }
            : {}),
        });

      await tx.cancellation.create({
        data: {
          bookingId: current.id,
          initiatedById: userId,
          initiatorRole,
          reason: body.reason ?? null,
          policySnapshot: current.cancellationPolicy,
          refundPercentage,
          refundableAmountMinor,
        },
      });

      await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledById: userId,
          cancellationReason: body.reason ?? null,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: current.status,
          toStatus: BookingStatus.CANCELLED,
          changedById: userId,
          reason: body.reason ?? `Cancelled by ${initiatorRole.toLowerCase()}`,
          metadata: {
            initiatorRole,
            refundPercentage,
            refundableAmountMinor,
          },
        },
      });

      if (refundableAmountMinor === 0 && netPaidMinor > 0) {
        await settlementsService.recordBookingEarningTx(tx, {
          bookingId: current.id,
          sourceEvent: 'CANCELLATION_FORFEITURE',
        });
      }

      if (initiatorRole === 'VENDOR') {
        await reputationService.recomputeVendorReputationTx(
          tx,
          current.vendorId
        );
      }

      return bookingsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    return sanitizeBooking(cancelled!);
  },

  async markDelivered(vendorOwnerId: string, bookingId: string) {
    const delivered = await prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the assigned vendor can mark this booking as delivered'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;

      if (current.status !== BookingStatus.CONFIRMED) {
        throw ApiError.conflict(
          `Only CONFIRMED bookings can be marked delivered (current status: ${current.status})`
        );
      }

      const now = new Date();
      await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.IN_PROGRESS,
          deliveredAt: now,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: BookingStatus.CONFIRMED,
          toStatus: BookingStatus.IN_PROGRESS,
          changedById: vendorOwnerId,
          reason: 'Vendor marked service as delivered; awaiting consumer confirmation',
        },
      });

      return bookingsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    await notificationsService.notifyUserSafely({
      userId: delivered!.consumerId,
      category: NotificationCategory.BOOKING,
      type: 'BOOKING_DELIVERED',
      title: `Service Marked Delivered (${delivered!.bookingReference})`,
      body: 'Your vendor marked this booking as delivered. Please review and confirm completion.',
      actionUrl: `/bookings/${delivered!.id}`,
      entityType: 'Booking',
      entityId: delivered!.id,
    });

    return sanitizeBooking(delivered!);
  },

  async confirmCompletion(consumerId: string, bookingId: string) {
    const completed = await prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.consumerId !== consumerId) {
        throw ApiError.forbidden(
          'Only the booking consumer can confirm completion'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;

      if (
        current.status !== BookingStatus.IN_PROGRESS ||
        !current.deliveredAt
      ) {
        throw ApiError.conflict(
          'Booking must be marked delivered by vendor before completion can be confirmed'
        );
      }

      if (current.paidAmountMinor < current.totalAmountMinor) {
        throw ApiError.conflict(
          'Cannot confirm completion until the full booking amount is paid'
        );
      }

      const now = new Date();
      await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.COMPLETED,
          completedAt: now,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: BookingStatus.IN_PROGRESS,
          toStatus: BookingStatus.COMPLETED,
          changedById: consumerId,
          reason: 'Consumer confirmed service completion',
        },
      });

      await settlementsService.recordBookingEarningTx(tx, {
        bookingId: current.id,
        sourceEvent: 'BOOKING_COMPLETED',
      });

      await reputationService.recomputeVendorReputationTx(
        tx,
        current.vendorId
      );

      return bookingsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    await notificationsService.notifyUserSafely({
      userId: completed!.vendor.ownerId,
      category: NotificationCategory.BOOKING,
      type: 'BOOKING_COMPLETED',
      title: `Booking ${completed!.bookingReference} Completed`,
      body: 'The consumer confirmed service completion. Your net earning is now recorded.',
      actionUrl: `/vendors/me/bookings/${completed!.id}`,
      entityType: 'Booking',
      entityId: completed!.id,
    });

    return sanitizeBooking(completed!);
  },

  async processExpiredBookings(now: Date = new Date()): Promise<number> {
    return bookingsRepository.expireDueBookingsBatch(now);
  },
};
