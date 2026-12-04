import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { reputationService } from '../reputation/reputation.service.js';
import { enforcementRepository } from './enforcement.repository.js';
import type {
  IssuePenaltyBodyInput,
  SuspendVendorBodyInput,
} from './enforcement.schema.js';

export interface ActiveVendorRestrictions {
  hasActiveUnpublication: boolean;
  hasActiveSuspension: boolean;
  hasActivePermanentBan: boolean;
  hasActiveBookingRestriction: boolean;
  totalRankingPenalty: number;
  activePenalties: Awaited<
    ReturnType<typeof enforcementRepository.findActivePenalties>
  >;
}

export const enforcementService = {
  async getActiveRestrictions(
    vendorId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<ActiveVendorRestrictions> {
    const activePenalties = await enforcementRepository.findActivePenalties(
      vendorId,
      db
    );

    let hasActiveUnpublication = false;
    let hasActiveSuspension = false;
    let hasActivePermanentBan = false;
    let hasActiveBookingRestriction = false;
    let totalRankingPenalty = 0;

    for (const penalty of activePenalties) {
      if (penalty.penaltyType === VendorPenaltyType.UNPUBLICATION) {
        hasActiveUnpublication = true;
      } else if (penalty.penaltyType === VendorPenaltyType.SUSPENSION) {
        hasActiveSuspension = true;
      } else if (penalty.penaltyType === VendorPenaltyType.PERMANENT_BAN) {
        hasActivePermanentBan = true;
      } else if (penalty.penaltyType === VendorPenaltyType.BOOKING_RESTRICTION) {
        hasActiveBookingRestriction = true;
      } else if (penalty.penaltyType === VendorPenaltyType.RANKING_PENALTY) {
        totalRankingPenalty += penalty.rankingPenalty;
      }
    }

    return {
      hasActiveUnpublication,
      hasActiveSuspension,
      hasActivePermanentBan,
      hasActiveBookingRestriction,
      totalRankingPenalty,
      activePenalties,
    };
  },

  async assertVendorOperationAllowed(
    vendor: { id: string; operationalStatus: VendorOperationalStatus },
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<void> {
    if (vendor.operationalStatus === VendorOperationalStatus.BANNED) {
      throw ApiError.forbidden('Vendor account is permanently banned');
    }
    if (vendor.operationalStatus !== VendorOperationalStatus.ACTIVE) {
      throw ApiError.forbidden(
        'Vendor account is not active for operational updates'
      );
    }

    const restrictions = await this.getActiveRestrictions(vendor.id, db);
    if (restrictions.hasActivePermanentBan) {
      throw ApiError.forbidden('Vendor account is permanently banned');
    }
    if (restrictions.hasActiveSuspension) {
      throw ApiError.forbidden('Vendor account is currently suspended');
    }
  },

  async revokeVerification(
    adminUserId: string,
    vendorId: string,
    reason: string
  ) {
    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');

      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          verificationStatus: VendorVerificationStatus.REVOKED,
          verifiedAt: null,
          isPublished: false,
        },
      });

      const penalty = await tx.vendorPenalty.create({
        data: {
          vendorId: vendor.id,
          penaltyType: VendorPenaltyType.VERIFICATION_REVOCATION,
          reason,
          issuedById: adminUserId,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_VERIFICATION_REVOKED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: {
          verificationStatus: vendor.verificationStatus,
          isPublished: vendor.isPublished,
        },
        newState: {
          verificationStatus: updatedVendor.verificationStatus,
          isPublished: updatedVendor.isPublished,
        },
        reason,
        metadata: { penaltyId: penalty.id },
      });

      return { vendor: updatedVendor, penalty };
    });
  },

  async adminUnpublish(adminUserId: string, vendorId: string, reason: string) {
    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');

      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: { isPublished: false },
      });

      const penalty = await tx.vendorPenalty.create({
        data: {
          vendorId: vendor.id,
          penaltyType: VendorPenaltyType.UNPUBLICATION,
          reason,
          issuedById: adminUserId,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_ADMIN_UNPUBLISHED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: { isPublished: vendor.isPublished },
        newState: { isPublished: false },
        reason,
        metadata: { penaltyId: penalty.id },
      });

      return { vendor: updatedVendor, penalty };
    });
  },

  async suspendVendor(
    adminUserId: string,
    vendorId: string,
    input: SuspendVendorBodyInput
  ) {
    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');
      if (vendor.operationalStatus === VendorOperationalStatus.BANNED) {
        throw ApiError.badRequest('Permanently banned vendor cannot be suspended');
      }

      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          operationalStatus: VendorOperationalStatus.SUSPENDED,
          isPublished: false,
        },
      });

      const penalty = await tx.vendorPenalty.create({
        data: {
          vendorId: vendor.id,
          penaltyType: VendorPenaltyType.SUSPENSION,
          reason: input.reason,
          issuedById: adminUserId,
          expiresAt: input.expiresAt ?? null,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_SUSPENDED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: {
          operationalStatus: vendor.operationalStatus,
          isPublished: vendor.isPublished,
        },
        newState: {
          operationalStatus: updatedVendor.operationalStatus,
          isPublished: false,
        },
        reason: input.reason,
        metadata: {
          penaltyId: penalty.id,
          expiresAt: input.expiresAt?.toISOString() ?? null,
        },
      });

      return { vendor: updatedVendor, penalty };
    });
  },

  async reinstateVendor(
    adminUserId: string,
    vendorId: string,
    reason: string
  ) {
    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');
      if (vendor.operationalStatus === VendorOperationalStatus.BANNED) {
        throw ApiError.badRequest('Permanently banned vendor cannot be reinstated');
      }

      const now = new Date();
      await tx.vendorPenalty.updateMany({
        where: {
          vendorId: vendor.id,
          penaltyType: VendorPenaltyType.SUSPENSION,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revokedById: adminUserId,
          revocationReason: reason,
        },
      });

      // Reinstatement restores operationalStatus only; it does NOT restore REVOKED verification or unrelated penalties.
      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          operationalStatus: VendorOperationalStatus.ACTIVE,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_REINSTATED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: { operationalStatus: vendor.operationalStatus },
        newState: { operationalStatus: updatedVendor.operationalStatus },
        reason,
      });

      return { vendor: updatedVendor };
    });
  },

  async banVendor(adminUserId: string, vendorId: string, reason: string) {
    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');

      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          operationalStatus: VendorOperationalStatus.BANNED,
          isPublished: false,
        },
      });

      const penalty = await tx.vendorPenalty.create({
        data: {
          vendorId: vendor.id,
          penaltyType: VendorPenaltyType.PERMANENT_BAN,
          reason,
          issuedById: adminUserId,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_PERMANENTLY_BANNED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: {
          operationalStatus: vendor.operationalStatus,
          isPublished: vendor.isPublished,
        },
        newState: {
          operationalStatus: updatedVendor.operationalStatus,
          isPublished: false,
        },
        reason,
        metadata: { penaltyId: penalty.id },
      });

      return { vendor: updatedVendor, penalty };
    });
  },

  async issuePenalty(
    adminUserId: string,
    vendorId: string,
    input: IssuePenaltyBodyInput
  ) {
    if (input.penaltyType === VendorPenaltyType.SUSPENSION) {
      return this.suspendVendor(adminUserId, vendorId, {
        reason: input.reason,
        expiresAt: input.expiresAt,
      });
    }
    if (input.penaltyType === VendorPenaltyType.UNPUBLICATION) {
      return this.adminUnpublish(adminUserId, vendorId, input.reason);
    }

    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({ where: { id: vendorId } });
      if (!vendor) throw ApiError.notFound('Vendor not found');

      const penalty = await tx.vendorPenalty.create({
        data: {
          vendorId: vendor.id,
          penaltyType: input.penaltyType,
          reason: input.reason,
          rankingPenalty:
            input.penaltyType === VendorPenaltyType.RANKING_PENALTY
              ? input.rankingPenalty
              : 0,
          issuedById: adminUserId,
          expiresAt: input.expiresAt ?? null,
        },
      });

      if (input.penaltyType === VendorPenaltyType.RANKING_PENALTY) {
        await reputationService.recomputeVendorReputationTx(tx, vendor.id);
      }

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_PENALTY_ISSUED',
        targetType: 'VendorPenalty',
        targetId: penalty.id,
        newState: {
          vendorId: vendor.id,
          penaltyType: penalty.penaltyType,
          rankingPenalty: penalty.rankingPenalty,
          expiresAt: penalty.expiresAt?.toISOString() ?? null,
        },
        reason: input.reason,
      });

      return { penalty };
    });
  },

  async listPenalties(vendorId: string) {
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true },
    });
    if (!vendor) throw ApiError.notFound('Vendor not found');

    const [penalties, restrictions] = await Promise.all([
      enforcementRepository.findAllPenalties(vendorId),
      this.getActiveRestrictions(vendorId),
    ]);

    return {
      penalties,
      summary: {
        hasActiveUnpublication: restrictions.hasActiveUnpublication,
        hasActiveSuspension: restrictions.hasActiveSuspension,
        hasActivePermanentBan: restrictions.hasActivePermanentBan,
        hasActiveBookingRestriction: restrictions.hasActiveBookingRestriction,
        totalRankingPenalty: restrictions.totalRankingPenalty,
      },
    };
  },

  async revokePenalty(
    adminUserId: string,
    vendorId: string,
    penaltyId: string,
    reason: string
  ) {
    return prisma.$transaction(async (tx) => {
      const penalty = await enforcementRepository.findPenaltyByIdForVendor(
        penaltyId,
        vendorId,
        tx
      );
      if (!penalty) throw ApiError.notFound('Penalty not found');
      if (penalty.revokedAt) {
        throw ApiError.badRequest('Penalty is already revoked');
      }

      const updatedPenalty = await tx.vendorPenalty.update({
        where: { id: penalty.id },
        data: {
          revokedAt: new Date(),
          revokedById: adminUserId,
          revocationReason: reason,
        },
      });

      if (penalty.penaltyType === VendorPenaltyType.SUSPENSION) {
        const remaining = await this.getActiveRestrictions(vendorId, tx);
        if (
          !remaining.hasActiveSuspension &&
          !remaining.hasActivePermanentBan
        ) {
          await tx.vendor.updateMany({
            where: {
              id: vendorId,
              operationalStatus: VendorOperationalStatus.SUSPENDED,
            },
            data: { operationalStatus: VendorOperationalStatus.ACTIVE },
          });
        }
      }

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'VENDOR_PENALTY_REVOKED',
        targetType: 'VendorPenalty',
        targetId: penalty.id,
        previousState: { revokedAt: null },
        newState: { revokedAt: updatedPenalty.revokedAt?.toISOString() },
        reason,
        metadata: { vendorId, penaltyType: penalty.penaltyType },
      });

      if (penalty.penaltyType === VendorPenaltyType.RANKING_PENALTY) {
        await reputationService.recomputeVendorReputationTx(tx, vendorId);
      }

      return { penalty: updatedPenalty };
    });
  },
};
