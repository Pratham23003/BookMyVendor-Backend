import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  BookingStatus,
  RefundStatus,
  Role,
} from '../../generated/prisma/enums.js';
import { paymentProviderService } from '../../integrations/payment-provider.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { bookingsRepository } from '../bookings/bookings.repository.js';
import { allocateRefundAcrossPayments } from './refunds.allocation.js';
import { refundsRepository } from './refunds.repository.js';
import type {
  AdminCancelBookingInput,
  InitiateRefundInput,
} from './refunds.validator.js';

const NON_CANCELLABLE_ADMIN_STATUSES: BookingStatus[] = [
  BookingStatus.COMPLETED,
  BookingStatus.REJECTED,
  BookingStatus.CANCELLED,
  BookingStatus.EXPIRED,
];

function sanitizeRefund<
  T extends {
    booking: {
      id: string;
      bookingReference: string;
      consumerId: string;
      vendor: { ownerId: string };
    };
  },
>(refund: T) {
  const { booking, ...rest } = refund;
  return {
    ...rest,
    booking: {
      id: booking.id,
      bookingReference: booking.bookingReference,
    },
  };
}

export const refundsService = {
  async initiateBookingRefunds(
    actorUserId: string,
    actorRoles: Role[],
    bookingId: string,
    input: InitiateRefundInput,
    headerIdempotencyKey?: string
  ) {
    const provider = paymentProviderService.getActiveProvider();
    const baseIdempotencyKey =
      headerIdempotencyKey?.trim() ||
      input.idempotencyKey ||
      `refund:${bookingId}`;

    return prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }

      const isAdmin = actorRoles.includes(Role.ADMIN);
      const isParticipant =
        initial.consumerId === actorUserId ||
        initial.vendor.ownerId === actorUserId;
      if (!isParticipant && !isAdmin) {
        throw ApiError.forbidden('You do not have access to this booking');
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const booking = (await bookingsRepository.findById(bookingId, tx))!;

      let targetRefundTotal = 0;
      let cancellationId: string | null = null;

      if (booking.status === BookingStatus.CANCELLED && booking.cancellation) {
        targetRefundTotal = booking.cancellation.refundableAmountMinor;
        cancellationId = booking.cancellation.id;
      } else if (booking.status === BookingStatus.EXPIRED) {
        const reconciliations = await tx.paymentReconciliationRecord.findMany({
          where: {
            bookingId: booking.id,
            status: 'REFUND_REQUIRED',
          },
          select: { amountMinor: true },
        });
        targetRefundTotal = reconciliations.reduce(
          (sum, r) => sum + r.amountMinor,
          0
        );
      } else {
        throw ApiError.conflict(
          `Booking in status ${booking.status} is not eligible for refund initiation`
        );
      }

      if (targetRefundTotal <= 0) {
        throw ApiError.conflict('No refundable amount is owed for this booking');
      }

      const existingRefunds =
        await refundsRepository.findActiveOrSucceededRefundsForBooking(
          booking.id,
          tx
        );
      const alreadyAllocatedTotal = existingRefunds.reduce(
        (sum, r) => sum + r.amountMinor,
        0
      );

      const remainingToAllocate = targetRefundTotal - alreadyAllocatedTotal;
      if (remainingToAllocate <= 0) {
        const allRefunds = await refundsRepository.findByBookingId(
          booking.id,
          tx
        );
        return {
          refunds: allRefunds.map(sanitizeRefund),
          idempotentReplay: true,
        };
      }

      const payments = await refundsRepository.findRefundablePaymentsForBooking(
        booking.id,
        tx
      );
      const candidates = payments.map((p) => {
        const pendingOrSucceededForPayment = existingRefunds
          .filter((r) => r.paymentId === p.id)
          .reduce((sum, r) => sum + r.amountMinor, 0);
        return {
          id: p.id,
          provider: p.provider,
          providerPaymentId: p.providerPaymentId,
          amountMinor: p.amountMinor,
          alreadyAllocatedMinor: Math.max(
            p.refundedAmountMinor,
            pendingOrSucceededForPayment
          ),
          currency: p.currency,
        };
      });

      const slices = allocateRefundAcrossPayments(
        remainingToAllocate,
        candidates
      );
      if (slices.length === 0) {
        throw ApiError.conflict(
          'No settled payments have remaining refundable balance'
        );
      }

      const createdRefunds = [];
      for (const slice of slices) {
        const refundId = crypto.randomUUID();
        const paymentKey = `${baseIdempotencyKey}:${slice.paymentId}`;
        const providerResp = await provider.createRefund({
          refundId,
          providerPaymentId: slice.providerPaymentId ?? slice.paymentId,
          amountMinor: slice.amountMinor,
          currency: slice.currency,
          reason: input.reason ?? null,
        });

        await tx.refund.create({
          data: {
            id: refundId,
            bookingId: booking.id,
            cancellationId,
            paymentId: slice.paymentId,
            initiatedById: actorUserId,
            provider: providerResp.provider,
            providerRefundId: providerResp.providerRefundId,
            idempotencyKey: paymentKey,
            amountMinor: slice.amountMinor,
            currency: slice.currency,
            status: RefundStatus.PROCESSING,
            reason: input.reason ?? booking.cancellation?.reason ?? null,
            attempts: {
              create: {
                provider: providerResp.provider,
                providerRefundId: providerResp.providerRefundId,
                status: RefundStatus.PROCESSING,
                requestPayload: {
                  paymentId: slice.paymentId,
                  amountMinor: slice.amountMinor,
                },
                responsePayload:
                  providerResp.rawResponse as Prisma.InputJsonValue,
              },
            },
          },
        });

        const full = (await refundsRepository.findById(refundId, tx))!;
        createdRefunds.push(sanitizeRefund(full));
      }

      return {
        refunds: createdRefunds,
        idempotentReplay: false,
      };
    });
  },

  async adminCancelBooking(
    adminUserId: string,
    bookingId: string,
    input: AdminCancelBookingInput
  ) {
    return prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const current = (await bookingsRepository.findById(bookingId, tx))!;

      if (NON_CANCELLABLE_ADMIN_STATUSES.includes(current.status)) {
        throw ApiError.conflict(
          `Booking in status ${current.status} cannot be cancelled`
        );
      }

      const now = new Date();
      const netPaidMinor = Math.max(
        0,
        current.paidAmountMinor - current.refundedAmountMinor
      );
      const refundableAmountMinor = Math.floor(
        (netPaidMinor * input.refundPercentage) / 100
      );

      await tx.cancellation.create({
        data: {
          bookingId: current.id,
          initiatedById: adminUserId,
          initiatorRole: 'ADMIN',
          reason: input.reason,
          policySnapshot: current.cancellationPolicy,
          refundPercentage:
            netPaidMinor > 0 ? input.refundPercentage : 0,
          refundableAmountMinor,
        },
      });

      const updated = await tx.booking.update({
        where: { id: current.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: now,
          cancelledById: adminUserId,
          cancellationReason: input.reason,
        },
      });

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: current.id,
          fromStatus: current.status,
          toStatus: BookingStatus.CANCELLED,
          changedById: adminUserId,
          reason: `Administrative cancellation: ${input.reason}`,
          metadata: {
            initiatorRole: 'ADMIN',
            refundPercentage: netPaidMinor > 0 ? input.refundPercentage : 0,
            refundableAmountMinor,
          },
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'BOOKING_ADMIN_CANCELLED',
        targetType: 'Booking',
        targetId: current.id,
        previousState: { status: current.status },
        newState: { status: updated.status, refundableAmountMinor },
        reason: input.reason,
      });

      return bookingsRepository.findById(current.id, tx);
    });
  },

  async listBookingRefunds(
    userId: string,
    userRoles: Role[],
    bookingId: string
  ) {
    const booking = await bookingsRepository.findById(bookingId);
    if (!booking) {
      throw ApiError.notFound('Booking not found');
    }
    const isAdmin = userRoles.includes(Role.ADMIN);
    if (
      booking.consumerId !== userId &&
      booking.vendor.ownerId !== userId &&
      !isAdmin
    ) {
      throw ApiError.forbidden('You do not have access to this booking');
    }
    const refunds = await refundsRepository.findByBookingId(bookingId);
    return refunds.map(sanitizeRefund);
  },

  async getRefundById(userId: string, userRoles: Role[], refundId: string) {
    const refund = await refundsRepository.findById(refundId);
    if (!refund) {
      throw ApiError.notFound('Refund not found');
    }
    const isAdmin = userRoles.includes(Role.ADMIN);
    if (
      refund.booking.consumerId !== userId &&
      refund.booking.vendor.ownerId !== userId &&
      !isAdmin
    ) {
      throw ApiError.forbidden('You do not have access to this refund');
    }
    return sanitizeRefund(refund);
  },
};
