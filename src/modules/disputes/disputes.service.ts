import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AppealStatus,
  DisputeStatus,
  NotificationCategory,
  ReportStatus,
  ReportTargetType,
  Role,
  VendorOperationalStatus,
  VendorPenaltyType,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { enforcementService } from '../enforcement/enforcement.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { reputationService } from '../reputation/reputation.service.js';
import { settlementsService } from '../settlements/settlements.service.js';
import { disputesRepository } from './disputes.repository.js';
import {
  ACTIVE_APPEAL_STATUSES,
  ACTIVE_REPORT_STATUSES,
  generateDisputeReference,
  isActiveDisputeStatus,
  isBookingDisputable,
  isTerminalDisputeStatus,
} from './disputes.utils.js';
import type {
  CreateAppealInput,
  CreateReportInput,
  ListAppealsQuery,
  ListDisputesQuery,
  ListReportsQuery,
  OpenDisputeInput,
  ResolveDisputeInput,
  ResolveReportInput,
  ReviewAppealInput,
  SubmitDisputeEvidenceInput,
} from './disputes.validator.js';

async function verifyReportTargetAndOwnership(
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string
): Promise<void> {
  if (targetType === ReportTargetType.USER) {
    if (targetId === reporterId) {
      throw ApiError.badRequest('You cannot report your own user account');
    }
    const user = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!user) throw ApiError.notFound('Reported user not found');
    return;
  }

  if (targetType === ReportTargetType.VENDOR) {
    const vendor = await prisma.vendor.findUnique({
      where: { id: targetId },
      select: { id: true, ownerId: true },
    });
    if (!vendor) throw ApiError.notFound('Reported vendor not found');
    if (vendor.ownerId === reporterId) {
      throw ApiError.badRequest('You cannot report your own vendor profile');
    }
    return;
  }

  if (targetType === ReportTargetType.REVIEW) {
    const review = await prisma.review.findUnique({
      where: { id: targetId },
      select: { id: true, consumerId: true },
    });
    if (!review) throw ApiError.notFound('Reported review not found');
    if (review.consumerId === reporterId) {
      throw ApiError.badRequest('You cannot report your own review');
    }
    return;
  }

  if (targetType === ReportTargetType.MESSAGE) {
    const msg = await prisma.message.findUnique({
      where: { id: targetId },
      select: { id: true, senderId: true },
    });
    if (!msg) throw ApiError.notFound('Reported message not found');
    if (msg.senderId === reporterId) {
      throw ApiError.badRequest('You cannot report your own message');
    }
    return;
  }

  if (targetType === ReportTargetType.BOOKING) {
    const booking = await prisma.booking.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!booking) throw ApiError.notFound('Reported booking not found');
  }
}

export const disputesService = {
  // ---------------- REPORTS ----------------
  async createReport(reporterId: string, input: CreateReportInput) {
    await verifyReportTargetAndOwnership(
      reporterId,
      input.targetType,
      input.targetId
    );

    const existingActive = await prisma.contentReport.findFirst({
      where: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        status: { in: [...ACTIVE_REPORT_STATUSES] as ReportStatus[] },
      },
    });
    if (existingActive) {
      throw ApiError.conflict(
        'You already have an active report pending review for this target'
      );
    }

    const created = await prisma.contentReport.create({
      data: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        description: input.description,
        ...(input.evidenceUrls
          ? { evidenceUrls: input.evidenceUrls as Prisma.InputJsonValue }
          : {}),
        status: ReportStatus.OPEN,
      },
    });

    return disputesRepository.findReportById(created.id);
  },

  async listMyReports(reporterId: string, query: ListReportsQuery) {
    const result = await disputesRepository.listReports({
      ...query,
      reporterId,
    });
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listAdminReports(query: ListReportsQuery) {
    const result = await disputesRepository.listReports(query);
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async resolveReport(
    adminUserId: string,
    reportId: string,
    input: ResolveReportInput
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await disputesRepository.findReportById(reportId, tx);
      if (!existing) {
        throw ApiError.notFound('Report not found');
      }

      if (
        existing.status === ReportStatus.RESOLVED_ACTION_TAKEN ||
        existing.status === ReportStatus.DISMISSED
      ) {
        throw ApiError.conflict(
          `Report is already in terminal status ${existing.status}`
        );
      }

      await tx.contentReport.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          reviewedById: adminUserId,
          resolutionNotes: input.resolutionNotes,
          reviewedAt: new Date(),
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'REPORT_REVIEWED',
        targetType: 'ContentReport',
        targetId: existing.id,
        previousState: { status: existing.status },
        newState: {
          status: input.status,
          resolutionNotes: input.resolutionNotes,
        },
        reason: input.resolutionNotes,
      });

      return disputesRepository.findReportById(existing.id, tx);
    });
  },

  // ---------------- DISPUTES ----------------
  async openBookingDispute(
    userId: string,
    bookingId: string,
    input: OpenDisputeInput
  ) {
    const dispute = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          vendor: { select: { id: true, ownerId: true } },
        },
      });
      if (!booking) {
        throw ApiError.notFound('Booking not found');
      }

      const isConsumer = booking.consumerId === userId;
      const isVendorOwner = booking.vendor.ownerId === userId;
      if (!isConsumer && !isVendorOwner) {
        throw ApiError.forbidden(
          'Only booking participants can open a dispute'
        );
      }

      await disputesRepository.lockBooking(tx, booking.id);

      if (!isBookingDisputable(booking.status)) {
        throw ApiError.conflict(
          `Disputes cannot be opened for a booking in status ${booking.status}`
        );
      }

      if (
        input.disputedAmountMinor !== undefined &&
        input.disputedAmountMinor > booking.totalAmountMinor
      ) {
        throw ApiError.badRequest(
          'Disputed amount cannot exceed booking total amount'
        );
      }

      const activeDisputes =
        await disputesRepository.findActiveDisputesForBooking(booking.id, tx);
      if (activeDisputes.length > 0) {
        throw ApiError.conflict(
          'An active dispute is already open for this booking'
        );
      }

      const respondentId = isConsumer
        ? booking.vendor.ownerId
        : booking.consumerId;

      const created = await tx.dispute.create({
        data: {
          disputeReference: generateDisputeReference(),
          bookingId: booking.id,
          openedById: userId,
          respondentId,
          initiatorRole: isConsumer ? 'CONSUMER' : 'VENDOR',
          category: input.category,
          summary: input.summary,
          description: input.description,
          disputedAmountMinor: input.disputedAmountMinor ?? null,
          status: DisputeStatus.OPEN,
        },
      });

      return disputesRepository.findDisputeById(created.id, tx);
    });

    await notificationsService.notifyUserSafely({
      userId: dispute!.respondentId,
      category: NotificationCategory.DISPUTE,
      type: 'DISPUTE_OPENED',
      title: `Dispute ${dispute!.disputeReference} Opened`,
      body: dispute!.summary,
      actionUrl: `/disputes/${dispute!.id}`,
      entityType: 'Dispute',
      entityId: dispute!.id,
    });

    return dispute;
  },

  async listMyDisputes(userId: string, query: ListDisputesQuery) {
    const result = await disputesRepository.listDisputes({
      ...query,
      participantUserId: userId,
    });
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async getDisputeById(
    userId: string,
    userRoles: Role[],
    disputeId: string
  ) {
    const dispute = await disputesRepository.findDisputeById(disputeId);
    if (!dispute) {
      throw ApiError.notFound('Dispute not found');
    }

    const isAdmin = userRoles.includes(Role.ADMIN);
    const isParticipant =
      dispute.openedById === userId || dispute.respondentId === userId;
    if (!isAdmin && !isParticipant) {
      throw ApiError.forbidden('You do not have access to this dispute');
    }

    return dispute;
  },

  async submitDisputeEvidence(
    userId: string,
    disputeId: string,
    input: SubmitDisputeEvidenceInput
  ) {
    const dispute = await disputesRepository.findDisputeById(disputeId);
    if (!dispute) {
      throw ApiError.notFound('Dispute not found');
    }

    const isParticipant =
      dispute.openedById === userId || dispute.respondentId === userId;
    if (!isParticipant) {
      throw ApiError.forbidden(
        'Only dispute participants can submit evidence'
      );
    }

    if (!isActiveDisputeStatus(dispute.status)) {
      throw ApiError.conflict(
        `Evidence cannot be added once dispute is in status ${dispute.status}`
      );
    }

    await prisma.disputeEvidence.create({
      data: {
        disputeId: dispute.id,
        submittedById: userId,
        note: input.note,
        ...(input.attachments
          ? { attachments: input.attachments as Prisma.InputJsonValue }
          : {}),
      },
    });

    return disputesRepository.findDisputeById(dispute.id);
  },

  async listAdminDisputes(query: ListDisputesQuery) {
    const result = await disputesRepository.listDisputes(query);
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async resolveAdminDispute(
    adminUserId: string,
    disputeId: string,
    input: ResolveDisputeInput
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "dispute" WHERE id = ${disputeId} FOR UPDATE`;
      const existing = await disputesRepository.findDisputeById(disputeId, tx);
      if (!existing) {
        throw ApiError.notFound('Dispute not found');
      }

      if (isTerminalDisputeStatus(existing.status)) {
        throw ApiError.conflict(
          `Dispute is already resolved with status ${existing.status}`
        );
      }

      const now = new Date();
      const isFinal = isTerminalDisputeStatus(input.status);

      await tx.dispute.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          resolvedById: isFinal ? adminUserId : null,
          resolutionNotes: input.resolutionNotes,
          outcomeAction: input.outcomeAction ?? null,
          resolvedAt: isFinal ? now : null,
        },
      });

      if (
        input.status === DisputeStatus.RESOLVED_FAVOR_CONSUMER &&
        input.reverseAvailableVendorEarning
      ) {
        await settlementsService.reverseBookingEarningIfPresentTx(
          tx,
          existing.bookingId
        );
      }

      if (isFinal) {
        await reputationService.recomputeVendorReputationTx(
          tx,
          existing.booking.vendorId
        );
      }

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: isFinal ? 'DISPUTE_RESOLVED' : 'DISPUTE_STATUS_UPDATED',
        targetType: 'Dispute',
        targetId: existing.id,
        previousState: { status: existing.status },
        newState: {
          status: input.status,
          outcomeAction: input.outcomeAction ?? null,
          reverseAvailableVendorEarning: input.reverseAvailableVendorEarning,
        },
        reason: input.resolutionNotes,
      });

      return disputesRepository.findDisputeById(existing.id, tx);
    });

    for (const participantId of [
      updated!.openedById,
      updated!.respondentId,
    ]) {
      await notificationsService.notifyUserSafely({
        userId: participantId,
        category: NotificationCategory.DISPUTE,
        type: 'DISPUTE_RESOLVED',
        title: `Dispute ${updated!.disputeReference} Updated: ${updated!.status}`,
        body: input.resolutionNotes,
        actionUrl: `/disputes/${updated!.id}`,
        entityType: 'Dispute',
        entityId: updated!.id,
      });
    }

    return updated;
  },

  // ---------------- APPEALS ----------------
  async createVendorAppeal(vendorOwnerId: string, input: CreateAppealInput) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true, operationalStatus: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    if (input.penaltyId) {
      const penalty = await prisma.vendorPenalty.findFirst({
        where: { id: input.penaltyId, vendorId: vendor.id },
      });
      if (!penalty) {
        throw ApiError.notFound('Penalty not found for this vendor');
      }
      if (penalty.revokedAt) {
        throw ApiError.conflict('Cannot appeal a penalty that is already revoked');
      }

      const duplicate = await prisma.enforcementAppeal.findFirst({
        where: {
          vendorId: vendor.id,
          penaltyId: penalty.id,
          status: { in: [...ACTIVE_APPEAL_STATUSES] as AppealStatus[] },
        },
      });
      if (duplicate) {
        throw ApiError.conflict(
          'An active appeal is already pending for this penalty'
        );
      }
    }

    const created = await prisma.enforcementAppeal.create({
      data: {
        vendorId: vendor.id,
        appellantId: vendorOwnerId,
        penaltyId: input.penaltyId ?? null,
        reason: input.reason,
        supportingNotes: input.supportingNotes ?? null,
        status: AppealStatus.PENDING,
      },
    });

    return disputesRepository.findAppealById(created.id);
  },

  async listMyVendorAppeals(vendorOwnerId: string, query: ListAppealsQuery) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const result = await disputesRepository.listAppeals({
      ...query,
      vendorId: vendor.id,
    });
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listAdminAppeals(query: ListAppealsQuery) {
    const result = await disputesRepository.listAppeals(query);
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async reviewAdminAppeal(
    adminUserId: string,
    appealId: string,
    input: ReviewAppealInput
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await disputesRepository.findAppealById(appealId, tx);
      if (!existing) {
        throw ApiError.notFound('Appeal not found');
      }

      if (
        existing.status === AppealStatus.APPROVED ||
        existing.status === AppealStatus.REJECTED
      ) {
        throw ApiError.conflict(
          `Appeal is already finalized in status ${existing.status}`
        );
      }

      const now = new Date();
      const isFinal =
        input.status === AppealStatus.APPROVED ||
        input.status === AppealStatus.REJECTED;

      await tx.enforcementAppeal.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          reviewedById: isFinal ? adminUserId : null,
          decisionNotes: input.decisionNotes,
          reviewedAt: isFinal ? now : null,
        },
      });

      if (
        input.status === AppealStatus.APPROVED &&
        existing.penaltyId &&
        existing.penalty &&
        !existing.penalty.revokedAt
      ) {
        await tx.vendorPenalty.update({
          where: { id: existing.penalty.id },
          data: {
            revokedAt: now,
            revokedById: adminUserId,
            revocationReason: `Appeal approved: ${input.decisionNotes}`,
          },
        });

        if (existing.penalty.penaltyType === VendorPenaltyType.SUSPENSION) {
          const remaining = await enforcementService.getActiveRestrictions(
            existing.vendorId,
            tx
          );
          if (
            !remaining.hasActiveSuspension &&
            !remaining.hasActivePermanentBan &&
            existing.vendor.operationalStatus ===
              VendorOperationalStatus.SUSPENDED
          ) {
            await tx.vendor.update({
              where: { id: existing.vendorId },
              data: { operationalStatus: VendorOperationalStatus.ACTIVE },
            });
          }
        }

        await reputationService.recomputeVendorReputationTx(
          tx,
          existing.vendorId
        );
      }

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'APPEAL_REVIEWED',
        targetType: 'EnforcementAppeal',
        targetId: existing.id,
        previousState: { status: existing.status },
        newState: {
          status: input.status,
          decisionNotes: input.decisionNotes,
        },
        reason: input.decisionNotes,
      });

      return disputesRepository.findAppealById(existing.id, tx);
    });

    await notificationsService.notifyUserSafely({
      userId: updated!.appellantId,
      category: NotificationCategory.APPEAL,
      type: 'APPEAL_REVIEWED',
      title: `Enforcement Appeal ${updated!.status}`,
      body: input.decisionNotes,
      actionUrl: '/vendors/me/appeals',
      entityType: 'EnforcementAppeal',
      entityId: updated!.id,
    });

    return updated;
  },
};
