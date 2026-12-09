import { prisma } from '../../config/database.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  AccountStatus,
  EnquiryStatus,
  QuotationStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { bookingsService } from '../bookings/bookings.service.js';
import { enquiriesRepository } from '../enquiries/enquiries.repository.js';
import {
  computeQuotationExpiry,
  computeQuotationTotals,
} from './quotations.pricing.js';
import { quotationsRepository } from './quotations.repository.js';
import type {
  CreateQuotationInput,
  ListQuotationsQuery,
  QuotationReasonBody,
  ReviseQuotationInput,
  UpdateQuotationInput,
} from './quotations.validator.js';

const ACTIVE_ENQUIRY_STATUSES: EnquiryStatus[] = [
  EnquiryStatus.OPEN,
  EnquiryStatus.IN_DISCUSSION,
];

function assertVendorEligible(vendor: {
  verificationStatus: VendorVerificationStatus;
  operationalStatus: VendorOperationalStatus;
  isPublished: boolean;
  owner: { status: AccountStatus };
  penalties: Array<{ id: string }>;
  services: Array<{ id: string }>;
}): void {
  const eligible =
    vendor.verificationStatus !== VendorVerificationStatus.REJECTED &&
    vendor.verificationStatus !== VendorVerificationStatus.REVOKED &&
    vendor.operationalStatus === VendorOperationalStatus.ACTIVE &&
    vendor.isPublished === true &&
    vendor.owner.status === AccountStatus.ACTIVE &&
    vendor.penalties.length === 0 &&
    vendor.services.length > 0;

  if (!eligible) {
    throw ApiError.forbidden(
      'Vendor is not currently eligible to create or send quotations'
    );
  }
}

function sanitizeQuotation<
  T extends { vendor: { ownerId: string } & Record<string, unknown> },
>(quotation: T) {
  const { ownerId: _ownerId, ...publicVendor } = quotation.vendor;
  return {
    ...quotation,
    vendor: publicVendor,
  };
}

export const quotationsService = {
  async createQuotation(
    vendorOwnerId: string,
    enquiryId: string,
    input: CreateQuotationInput
  ) {
    const totals = computeQuotationTotals({
      items: input.items,
      discountMinor: input.discountMinor,
      requiredAdvanceMinor: input.requiredAdvanceMinor,
    });

    const created = await prisma.$transaction(async (tx) => {
      const enquiry = await quotationsRepository.findEnquiryForQuotation(
        enquiryId,
        tx
      );
      if (!enquiry) {
        throw ApiError.notFound('Enquiry not found');
      }
      if (enquiry.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the target vendor can create a quotation for this enquiry'
        );
      }

      assertVendorEligible(enquiry.vendor);

      if (!ACTIVE_ENQUIRY_STATUSES.includes(enquiry.status)) {
        throw ApiError.conflict(
          `Cannot create quotation when enquiry status is ${enquiry.status}`
        );
      }

      await quotationsRepository.lockEnquiry(tx, enquiry.id);

      const accepted = await quotationsRepository.findAcceptedOnEnquiry(
        enquiry.id,
        tx
      );
      if (accepted) {
        throw ApiError.conflict(
          'An accepted quotation already exists for this enquiry'
        );
      }

      const resolvedServiceId =
        input.serviceId !== undefined ? input.serviceId : enquiry.serviceId;
      if (resolvedServiceId) {
        const validService =
          await enquiriesRepository.findActiveServiceForVendor(
            resolvedServiceId,
            enquiry.vendorId
          );
        if (!validService) {
          throw ApiError.badRequest(
            'Selected service is invalid, inactive, or does not belong to this vendor'
          );
        }
      }

      const eventStartAt = input.eventStartAt ?? enquiry.eventStartAt;
      const eventEndAt =
        input.eventEndAt !== undefined ? input.eventEndAt : enquiry.eventEndAt;
      if (eventEndAt && eventEndAt.getTime() < eventStartAt.getTime()) {
        throw ApiError.badRequest('eventEndAt must be on or after eventStartAt');
      }

      const revisionNumber = await quotationsRepository.getNextRevisionNumber(
        tx,
        enquiry.id
      );

      const quotation = await tx.quotation.create({
        data: {
          enquiryId: enquiry.id,
          vendorId: enquiry.vendorId,
          consumerId: enquiry.consumerId,
          serviceId: resolvedServiceId ?? null,
          revisionNumber,
          title: input.title,
          serviceRequirements: input.serviceRequirements,
          eventStartAt,
          eventEndAt: eventEndAt ?? null,
          eventLocation: input.eventLocation ?? enquiry.eventLocation,
          eventCity: input.eventCity ?? enquiry.eventCity,
          eventState: input.eventState ?? enquiry.eventState,
          subtotalMinor: totals.subtotalMinor,
          discountMinor: totals.discountMinor,
          totalAmountMinor: totals.totalAmountMinor,
          currency: input.currency,
          requiredAdvanceMinor: totals.requiredAdvanceMinor,
          remainingBalanceMinor: totals.remainingBalanceMinor,
          cancellationPolicy: input.cancellationPolicy,
          termsAndConditions: input.termsAndConditions ?? null,
          validityHours: input.validityHours,
          status: QuotationStatus.DRAFT,
          items: {
            create: totals.items,
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: QuotationStatus.DRAFT,
              changedById: vendorOwnerId,
              reason: 'Initial quotation draft created',
            },
          },
        },
        select: { id: true },
      });

      return quotationsRepository.findById(quotation.id, tx);
    });

    return sanitizeQuotation(created!);
  },

  async listMyQuotations(userId: string, query: ListQuotationsQuery) {
    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await quotationsRepository.listForUser(
      userId,
      {
        role: query.role,
        ...(query.status ? { status: query.status } : {}),
        ...(query.enquiryId ? { enquiryId: query.enquiryId } : {}),
        skip,
        take: query.limit,
      }
    );

    const now = new Date();
    const normalized = await Promise.all(
      items.map(async (q) => {
        if (
          q.status === QuotationStatus.SENT &&
          q.expiresAt &&
          q.expiresAt.getTime() <= now.getTime()
        ) {
          await quotationsRepository.markExpiredIfDue(q.id, userId, now);
          const refreshed = await quotationsRepository.findById(q.id);
          return sanitizeQuotation(refreshed ?? q);
        }
        return sanitizeQuotation(q);
      })
    );

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    return {
      items: normalized,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1 && totalPages > 0,
      },
    };
  },

  async getQuotationById(userId: string, quotationId: string) {
    let quotation = await quotationsRepository.findById(quotationId);
    if (!quotation) {
      throw ApiError.notFound('Quotation not found');
    }
    if (
      quotation.consumerId !== userId &&
      quotation.vendor.ownerId !== userId
    ) {
      throw ApiError.forbidden('You do not have access to this quotation');
    }

    const now = new Date();
    if (
      quotation.status === QuotationStatus.SENT &&
      quotation.expiresAt &&
      quotation.expiresAt.getTime() <= now.getTime()
    ) {
      await quotationsRepository.markExpiredIfDue(quotation.id, userId, now);
      quotation = (await quotationsRepository.findById(quotation.id))!;
    }

    return sanitizeQuotation(quotation);
  },

  async updateDraftQuotation(
    vendorOwnerId: string,
    quotationId: string,
    input: UpdateQuotationInput
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await quotationsRepository.findById(quotationId, tx);
      if (!existing) {
        throw ApiError.notFound('Quotation not found');
      }
      if (existing.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden('Only the issuing vendor can edit this quotation');
      }
      if (existing.status !== QuotationStatus.DRAFT) {
        throw ApiError.conflict(
          `Only DRAFT quotations can be edited; create a revision instead (current status: ${existing.status})`
        );
      }

      const enquiry = await quotationsRepository.findEnquiryForQuotation(
        existing.enquiryId,
        tx
      );
      if (!enquiry) throw ApiError.notFound('Enquiry not found');
      assertVendorEligible(enquiry.vendor);

      const nextServiceId =
        input.serviceId !== undefined ? input.serviceId : existing.serviceId;
      if (nextServiceId) {
        const validService =
          await enquiriesRepository.findActiveServiceForVendor(
            nextServiceId,
            existing.vendorId
          );
        if (!validService) {
          throw ApiError.badRequest(
            'Selected service is invalid, inactive, or does not belong to this vendor'
          );
        }
      }

      const nextStartAt = input.eventStartAt ?? existing.eventStartAt;
      const nextEndAt =
        input.eventEndAt !== undefined ? input.eventEndAt : existing.eventEndAt;
      if (nextEndAt && nextEndAt.getTime() < nextStartAt.getTime()) {
        throw ApiError.badRequest('eventEndAt must be on or after eventStartAt');
      }

      const mergedItems = input.items ?? existing.items;
      const mergedDiscount = input.discountMinor ?? existing.discountMinor;
      const mergedAdvance =
        input.requiredAdvanceMinor ?? existing.requiredAdvanceMinor;
      const totals = computeQuotationTotals({
        items: mergedItems,
        discountMinor: mergedDiscount,
        requiredAdvanceMinor: mergedAdvance,
      });

      if (input.items) {
        await tx.quotationItem.deleteMany({
          where: { quotationId: existing.id },
        });
      }

      await tx.quotation.update({
        where: { id: existing.id },
        data: {
          ...(input.serviceId !== undefined
            ? { serviceId: input.serviceId }
            : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.serviceRequirements !== undefined
            ? { serviceRequirements: input.serviceRequirements }
            : {}),
          ...(input.eventStartAt !== undefined
            ? { eventStartAt: nextStartAt }
            : {}),
          ...(input.eventEndAt !== undefined ? { eventEndAt: nextEndAt } : {}),
          ...(input.eventLocation !== undefined
            ? { eventLocation: input.eventLocation }
            : {}),
          ...(input.eventCity !== undefined
            ? { eventCity: input.eventCity }
            : {}),
          ...(input.eventState !== undefined
            ? { eventState: input.eventState }
            : {}),
          ...(input.cancellationPolicy !== undefined
            ? { cancellationPolicy: input.cancellationPolicy }
            : {}),
          ...(input.termsAndConditions !== undefined
            ? { termsAndConditions: input.termsAndConditions }
            : {}),
          ...(input.validityHours !== undefined
            ? { validityHours: input.validityHours }
            : {}),
          subtotalMinor: totals.subtotalMinor,
          discountMinor: totals.discountMinor,
          totalAmountMinor: totals.totalAmountMinor,
          requiredAdvanceMinor: totals.requiredAdvanceMinor,
          remainingBalanceMinor: totals.remainingBalanceMinor,
          ...(input.items
            ? {
                items: {
                  create: totals.items,
                },
              }
            : {}),
        },
      });

      return quotationsRepository.findById(existing.id, tx);
    });

    return sanitizeQuotation(updated!);
  },

  async sendQuotation(vendorOwnerId: string, quotationId: string) {
    const sent = await prisma.$transaction(async (tx) => {
      const existing = await quotationsRepository.findById(quotationId, tx);
      if (!existing) {
        throw ApiError.notFound('Quotation not found');
      }
      if (existing.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden('Only the issuing vendor can send this quotation');
      }

      const enquiry = await quotationsRepository.findEnquiryForQuotation(
        existing.enquiryId,
        tx
      );
      if (!enquiry) throw ApiError.notFound('Enquiry not found');
      assertVendorEligible(enquiry.vendor);

      if (!ACTIVE_ENQUIRY_STATUSES.includes(enquiry.status)) {
        throw ApiError.conflict(
          `Cannot send quotation when enquiry status is ${enquiry.status}`
        );
      }

      await quotationsRepository.lockEnquiry(tx, enquiry.id);

      const current = await quotationsRepository.findById(quotationId, tx);
      if (!current || current.status !== QuotationStatus.DRAFT) {
        throw ApiError.conflict(
          `Only DRAFT quotations can be sent (current status: ${current?.status ?? 'UNKNOWN'})`
        );
      }

      const now = new Date();
      const accepted = await quotationsRepository.findAcceptedOnEnquiry(
        enquiry.id,
        tx
      );
      if (accepted) {
        throw ApiError.conflict(
          'An accepted quotation already exists for this enquiry'
        );
      }

      const activeSent = await quotationsRepository.findActiveSentOnEnquiry(
        enquiry.id,
        now,
        tx
      );
      if (activeSent) {
        throw ApiError.conflict(
          'Another active SENT quotation exists for this enquiry. Revise or withdraw it first.'
        );
      }

      const expiresAt = computeQuotationExpiry(
        now,
        current.validityHours,
        current.eventStartAt
      );

      await tx.quotation.update({
        where: { id: current.id },
        data: {
          status: QuotationStatus.SENT,
          sentAt: now,
          expiresAt,
        },
      });

      await tx.quotationStatusHistory.create({
        data: {
          quotationId: current.id,
          fromStatus: QuotationStatus.DRAFT,
          toStatus: QuotationStatus.SENT,
          changedById: vendorOwnerId,
          reason: 'Quotation sent to consumer',
        },
      });

      if (enquiry.status === EnquiryStatus.OPEN) {
        await tx.enquiry.updateMany({
          where: { id: enquiry.id, status: EnquiryStatus.OPEN },
          data: { status: EnquiryStatus.IN_DISCUSSION },
        });
      }

      return quotationsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    return sanitizeQuotation(sent!);
  },

  async reviseQuotation(
    vendorOwnerId: string,
    quotationId: string,
    input: ReviseQuotationInput
  ) {
    const revised = await prisma.$transaction(async (tx) => {
      const sourceMeta = await quotationsRepository.findById(quotationId, tx);
      if (!sourceMeta) {
        throw ApiError.notFound('Quotation not found');
      }
      if (sourceMeta.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the issuing vendor can revise this quotation'
        );
      }

      const enquiry = await quotationsRepository.findEnquiryForQuotation(
        sourceMeta.enquiryId,
        tx
      );
      if (!enquiry) throw ApiError.notFound('Enquiry not found');
      assertVendorEligible(enquiry.vendor);

      if (!ACTIVE_ENQUIRY_STATUSES.includes(enquiry.status)) {
        throw ApiError.conflict(
          `Cannot revise quotation when enquiry status is ${enquiry.status}`
        );
      }

      await quotationsRepository.lockEnquiry(tx, enquiry.id);

      const source = (await quotationsRepository.findById(quotationId, tx))!;
      const now = new Date();

      if (
        source.status === QuotationStatus.SENT &&
        source.expiresAt &&
        source.expiresAt.getTime() <= now.getTime()
      ) {
        await quotationsRepository.markExpiredIfDue(
          source.id,
          vendorOwnerId,
          now,
          tx
        );
        source.status = QuotationStatus.EXPIRED;
      }

      if (
        source.status === QuotationStatus.DRAFT ||
        source.status === QuotationStatus.ACCEPTED ||
        source.status === QuotationStatus.SUPERSEDED
      ) {
        throw ApiError.conflict(
          `Quotation in status ${source.status} cannot be revised`
        );
      }

      const accepted = await quotationsRepository.findAcceptedOnEnquiry(
        enquiry.id,
        tx
      );
      if (accepted) {
        throw ApiError.conflict(
          'An accepted quotation already exists for this enquiry'
        );
      }

      const nextServiceId =
        input.serviceId !== undefined ? input.serviceId : source.serviceId;
      if (nextServiceId) {
        const validService =
          await enquiriesRepository.findActiveServiceForVendor(
            nextServiceId,
            source.vendorId
          );
        if (!validService) {
          throw ApiError.badRequest(
            'Selected service is invalid, inactive, or does not belong to this vendor'
          );
        }
      }

      const nextStartAt = input.eventStartAt ?? source.eventStartAt;
      const nextEndAt =
        input.eventEndAt !== undefined ? input.eventEndAt : source.eventEndAt;
      if (nextEndAt && nextEndAt.getTime() < nextStartAt.getTime()) {
        throw ApiError.badRequest('eventEndAt must be on or after eventStartAt');
      }

      const totals = computeQuotationTotals({
        items: input.items ?? source.items,
        discountMinor: input.discountMinor ?? source.discountMinor,
        requiredAdvanceMinor:
          input.requiredAdvanceMinor ?? source.requiredAdvanceMinor,
      });

      const validityHours = input.validityHours ?? source.validityHours;
      const nextStatus = input.sendImmediately
        ? QuotationStatus.SENT
        : QuotationStatus.DRAFT;
      const expiresAt = input.sendImmediately
        ? computeQuotationExpiry(now, validityHours, nextStartAt)
        : null;

      if (source.status === QuotationStatus.SENT) {
        await tx.quotation.update({
          where: { id: source.id },
          data: {
            status: QuotationStatus.SUPERSEDED,
            supersededAt: now,
          },
        });
        await tx.quotationStatusHistory.create({
          data: {
            quotationId: source.id,
            fromStatus: QuotationStatus.SENT,
            toStatus: QuotationStatus.SUPERSEDED,
            changedById: vendorOwnerId,
            reason: 'Superseded by a newer revision',
          },
        });
      }

      const revisionNumber = await quotationsRepository.getNextRevisionNumber(
        tx,
        enquiry.id
      );

      const newQuotation = await tx.quotation.create({
        data: {
          enquiryId: enquiry.id,
          vendorId: source.vendorId,
          consumerId: source.consumerId,
          serviceId: nextServiceId ?? null,
          parentQuotationId: source.id,
          rootQuotationId: source.rootQuotationId ?? source.id,
          revisionNumber,
          title: input.title ?? source.title,
          serviceRequirements:
            input.serviceRequirements ?? source.serviceRequirements,
          eventStartAt: nextStartAt,
          eventEndAt: nextEndAt ?? null,
          eventLocation: input.eventLocation ?? source.eventLocation,
          eventCity: input.eventCity ?? source.eventCity,
          eventState: input.eventState ?? source.eventState,
          subtotalMinor: totals.subtotalMinor,
          discountMinor: totals.discountMinor,
          totalAmountMinor: totals.totalAmountMinor,
          currency: source.currency,
          requiredAdvanceMinor: totals.requiredAdvanceMinor,
          remainingBalanceMinor: totals.remainingBalanceMinor,
          cancellationPolicy:
            input.cancellationPolicy ?? source.cancellationPolicy,
          termsAndConditions:
            input.termsAndConditions !== undefined
              ? input.termsAndConditions
              : source.termsAndConditions,
          validityHours,
          expiresAt,
          status: nextStatus,
          sentAt: input.sendImmediately ? now : null,
          items: {
            create: totals.items,
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: nextStatus,
              changedById: vendorOwnerId,
              reason: `Revision ${revisionNumber} created from quotation ${source.id}`,
            },
          },
        },
        select: { id: true },
      });

      return quotationsRepository.findById(newQuotation.id, tx);
    });

    return sanitizeQuotation(revised!);
  },

  async acceptQuotation(consumerId: string, quotationId: string) {
    try {
      const accepted = await prisma.$transaction(async (tx) => {
        const initial = await quotationsRepository.findById(quotationId, tx);
        if (!initial) {
          throw ApiError.notFound('Quotation not found');
        }
        if (initial.consumerId !== consumerId) {
          throw ApiError.forbidden('Only the enquiry consumer can accept it');
        }

        await quotationsRepository.lockEnquiry(tx, initial.enquiryId);

        const current = (await quotationsRepository.findById(quotationId, tx))!;
        const now = new Date();

        if (
          current.status === QuotationStatus.SENT &&
          current.expiresAt &&
          current.expiresAt.getTime() <= now.getTime()
        ) {
          await quotationsRepository.markExpiredIfDue(
            current.id,
            consumerId,
            now,
            tx
          );
          throw ApiError.conflict('Quotation has expired and cannot be accepted');
        }

        if (current.status !== QuotationStatus.SENT) {
          throw ApiError.conflict(
            `Quotation in status ${current.status} cannot be accepted`
          );
        }

        if (current.eventStartAt.getTime() <= now.getTime()) {
          throw ApiError.conflict(
            'Cannot accept quotation after the scheduled service start time'
          );
        }

        const alreadyAccepted =
          await quotationsRepository.findAcceptedOnEnquiry(
            current.enquiryId,
            tx
          );
        if (alreadyAccepted) {
          throw ApiError.conflict(
            'Another quotation on this enquiry has already been accepted'
          );
        }

        const updated = await tx.quotation.updateMany({
          where: {
            id: current.id,
            status: QuotationStatus.SENT,
          },
          data: {
            status: QuotationStatus.ACCEPTED,
            acceptedAt: now,
          },
        });
        if (updated.count === 0) {
          throw ApiError.conflict('Quotation status changed concurrently');
        }

        await tx.quotationStatusHistory.create({
          data: {
            quotationId: current.id,
            fromStatus: QuotationStatus.SENT,
            toStatus: QuotationStatus.ACCEPTED,
            changedById: consumerId,
            reason: 'Consumer accepted quotation',
          },
        });

        const booking = await bookingsService.createBookingFromAcceptedQuotation(
          tx,
          {
            quotation: current,
            acceptedAt: now,
            acceptedById: consumerId,
          }
        );

        const refreshed = await quotationsRepository.findById(current.id, tx);
        return { quotation: refreshed!, booking };
      });

      return {
        ...sanitizeQuotation(accepted.quotation),
        booking: accepted.booking,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw ApiError.conflict(
          'Another quotation on this enquiry has already been accepted'
        );
      }
      throw error;
    }
  },

  async rejectQuotation(
    consumerId: string,
    quotationId: string,
    body: QuotationReasonBody
  ) {
    const rejected = await prisma.$transaction(async (tx) => {
      const initial = await quotationsRepository.findById(quotationId, tx);
      if (!initial) {
        throw ApiError.notFound('Quotation not found');
      }
      if (initial.consumerId !== consumerId) {
        throw ApiError.forbidden('Only the enquiry consumer can reject it');
      }

      await quotationsRepository.lockEnquiry(tx, initial.enquiryId);
      const current = (await quotationsRepository.findById(quotationId, tx))!;
      const now = new Date();

      if (
        current.status === QuotationStatus.SENT &&
        current.expiresAt &&
        current.expiresAt.getTime() <= now.getTime()
      ) {
        await quotationsRepository.markExpiredIfDue(
          current.id,
          consumerId,
          now,
          tx
        );
        throw ApiError.conflict('Quotation has already expired');
      }

      if (current.status !== QuotationStatus.SENT) {
        throw ApiError.conflict(
          `Quotation in status ${current.status} cannot be rejected`
        );
      }

      await tx.quotation.update({
        where: { id: current.id },
        data: {
          status: QuotationStatus.REJECTED,
          rejectedAt: now,
          rejectionReason: body.reason ?? null,
        },
      });

      await tx.quotationStatusHistory.create({
        data: {
          quotationId: current.id,
          fromStatus: QuotationStatus.SENT,
          toStatus: QuotationStatus.REJECTED,
          changedById: consumerId,
          reason: body.reason ?? 'Consumer rejected quotation',
        },
      });

      return quotationsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    return sanitizeQuotation(rejected!);
  },

  async withdrawQuotation(
    vendorOwnerId: string,
    quotationId: string,
    body: QuotationReasonBody
  ) {
    const withdrawn = await prisma.$transaction(async (tx) => {
      const initial = await quotationsRepository.findById(quotationId, tx);
      if (!initial) {
        throw ApiError.notFound('Quotation not found');
      }
      if (initial.vendor.ownerId !== vendorOwnerId) {
        throw ApiError.forbidden(
          'Only the issuing vendor can withdraw this quotation'
        );
      }

      await quotationsRepository.lockEnquiry(tx, initial.enquiryId);
      const current = (await quotationsRepository.findById(quotationId, tx))!;
      const now = new Date();

      if (
        current.status === QuotationStatus.SENT &&
        current.expiresAt &&
        current.expiresAt.getTime() <= now.getTime()
      ) {
        await quotationsRepository.markExpiredIfDue(
          current.id,
          vendorOwnerId,
          now,
          tx
        );
        throw ApiError.conflict('Quotation has already expired');
      }

      if (
        current.status !== QuotationStatus.DRAFT &&
        current.status !== QuotationStatus.SENT
      ) {
        throw ApiError.conflict(
          `Quotation in status ${current.status} cannot be withdrawn`
        );
      }

      await tx.quotation.update({
        where: { id: current.id },
        data: {
          status: QuotationStatus.WITHDRAWN,
          withdrawnAt: now,
          withdrawalReason: body.reason ?? null,
        },
      });

      await tx.quotationStatusHistory.create({
        data: {
          quotationId: current.id,
          fromStatus: current.status,
          toStatus: QuotationStatus.WITHDRAWN,
          changedById: vendorOwnerId,
          reason: body.reason ?? 'Vendor withdrew quotation',
        },
      });

      return quotationsRepository.findById(current.id, tx);
    }, { maxWait: 10000, timeout: 20000 });

    return sanitizeQuotation(withdrawn!);
  },
};
