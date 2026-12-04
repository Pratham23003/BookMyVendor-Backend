import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ReputationTier } from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { discoveryRepository } from '../discovery/discovery.repository.js';
import { reputationRepository } from './reputation.repository.js';
import { computeReputationBreakdown } from './reputation.scoring.js';
import type { ReputationHistoryQuery } from './reputation.validator.js';

export const reputationService = {
  async recomputeVendorReputationTx(
    tx: Prisma.TransactionClient,
    vendorId: string
  ) {
    await reputationRepository.lockVendor(tx, vendorId);
    const gathered = await reputationRepository.gatherMetricsForVendor(
      vendorId,
      tx
    );
    if (!gathered) {
      throw ApiError.notFound('Vendor not found');
    }

    const breakdown = computeReputationBreakdown(gathered.metrics);

    return reputationRepository.saveReputationAndSnapshotTx(tx, {
      vendorId,
      averageRating: gathered.metrics.averageRating,
      reviewCount: gathered.metrics.reviewCount,
      completedBookingsCount: gathered.metrics.completedBookingsCount,
      totalBookingsCount: gathered.metrics.totalBookingsCount,
      completionRate: breakdown.completionRate,
      vendorCancellationCount: gathered.metrics.vendorCancelledCount,
      responseRate: breakdown.responseRate,
      activePenaltyScore: gathered.metrics.activePenaltyScore,
      reputationScore: breakdown.reputationScore,
      tier: breakdown.tier as ReputationTier,
      breakdown: breakdown as unknown as Record<string, unknown>,
    });
  },

  async recomputeVendorReputation(vendorId: string) {
    return prisma.$transaction((tx) =>
      this.recomputeVendorReputationTx(tx, vendorId)
    );
  },

  async adminRecomputeVendorReputation(adminUserId: string, vendorId: string) {
    return prisma.$transaction(async (tx) => {
      const result = await this.recomputeVendorReputationTx(tx, vendorId);

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'REPUTATION_RECOMPUTED',
        targetType: 'Vendor',
        targetId: vendorId,
        newState: {
          reputationScore: result.vendor.reputationScore,
          reputationTier: result.vendor.reputationTier,
        },
      });

      return result;
    });
  },

  async adminRecomputeAllReputations(adminUserId: string) {
    const vendors = await prisma.vendor.findMany({
      select: { id: true },
    });

    const results = [];
    for (const v of vendors) {
      const res = await this.recomputeVendorReputation(v.id);
      results.push({
        vendorId: v.id,
        reputationScore: res.vendor.reputationScore,
        reputationTier: res.vendor.reputationTier,
      });
    }

    await auditService.record(prisma, {
      actorUserId: adminUserId,
      action: 'REPUTATION_BATCH_RECOMPUTED',
      targetType: 'Vendor',
      targetId: 'ALL',
      newState: { processedCount: results.length },
    });

    return {
      processedCount: results.length,
      items: results,
    };
  },

  async getMyVendorReputation(
    vendorOwnerId: string,
    query: ReputationHistoryQuery
  ) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const gathered = await reputationRepository.gatherMetricsForVendor(vendor.id);
    if (!gathered) {
      throw ApiError.notFound('Vendor not found');
    }

    const breakdown = computeReputationBreakdown(gathered.metrics);
    const recentSnapshots = await reputationRepository.listSnapshotsForVendor(
      vendor.id,
      query.limit
    );

    return {
      vendor: gathered.vendor,
      metrics: gathered.metrics,
      breakdown,
      recentSnapshots,
    };
  },

  async getPublicVendorReputation(slug: string) {
    const eligible = await discoveryRepository.findEligibleVendorBySlug(slug);
    if (!eligible) {
      throw ApiError.notFound('Vendor not found');
    }

    const gathered = await reputationRepository.gatherMetricsForVendor(
      eligible.id
    );
    if (!gathered) {
      throw ApiError.notFound('Vendor not found');
    }

    const breakdown = computeReputationBreakdown(gathered.metrics);

    return {
      vendor: {
        id: eligible.id,
        businessName: eligible.businessName,
        slug: eligible.slug,
      },
      reputationScore: gathered.vendor.reputationScore,
      reputationTier: gathered.vendor.reputationTier,
      averageRating: gathered.vendor.averageRating,
      reviewCount: gathered.vendor.reviewCount,
      completedBookingsCount: gathered.metrics.completedBookingsCount,
      completionRate: breakdown.completionRate,
      responseRate: breakdown.responseRate,
      reputationUpdatedAt: gathered.vendor.reputationUpdatedAt,
    };
  },
};
