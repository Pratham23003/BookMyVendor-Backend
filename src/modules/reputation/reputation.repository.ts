import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  BookingStatus,
  EnquiryStatus,
  ReputationTier,
} from '../../generated/prisma/enums.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const reputationRepository = {
  async lockVendor(tx: Prisma.TransactionClient, vendorId: string) {
    await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendorId} FOR UPDATE`;
  },

  async gatherMetricsForVendor(vendorId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    const now = new Date();

    const vendor = await client.vendor.findUnique({
      where: { id: vendorId },
      select: {
        id: true,
        ownerId: true,
        businessName: true,
        slug: true,
        averageRating: true,
        reviewCount: true,
        reputationScore: true,
        reputationTier: true,
        reputationUpdatedAt: true,
      },
    });

    if (!vendor) {
      return null;
    }

    const [
      totalBookingsCount,
      completedBookingsCount,
      vendorCancelledCount,
      expiredApprovalCount,
      totalEnquiriesCount,
      respondedEnquiriesCount,
      penaltyAgg,
    ] = await Promise.all([
      client.booking.count({ where: { vendorId } }),
      client.booking.count({
        where: { vendorId, status: BookingStatus.COMPLETED },
      }),
      client.booking.count({
        where: {
          vendorId,
          status: BookingStatus.CANCELLED,
          cancellation: { is: { initiatorRole: 'VENDOR' } },
        },
      }),
      client.booking.count({
        where: {
          vendorId,
          status: BookingStatus.EXPIRED,
          approvedAt: null,
        },
      }),
      client.enquiry.count({
        where: {
          vendorId,
          status: { not: EnquiryStatus.CANCELLED },
        },
      }),
      client.enquiry.count({
        where: {
          vendorId,
          status: {
            in: [
              EnquiryStatus.IN_DISCUSSION,
              EnquiryStatus.DECLINED,
              EnquiryStatus.CLOSED,
            ],
          },
        },
      }),
      client.vendorPenalty.aggregate({
        where: {
          vendorId,
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        _sum: {
          rankingPenalty: true,
        },
      }),
    ]);

    return {
      vendor,
      metrics: {
        averageRating: vendor.averageRating,
        reviewCount: vendor.reviewCount,
        completedBookingsCount,
        vendorCancelledCount,
        expiredApprovalCount,
        totalBookingsCount,
        respondedEnquiriesCount,
        totalEnquiriesCount,
        activePenaltyScore: penaltyAgg._sum.rankingPenalty ?? 0,
      },
    };
  },

  async saveReputationAndSnapshotTx(
    tx: Prisma.TransactionClient,
    params: {
      vendorId: string;
      averageRating: number;
      reviewCount: number;
      completedBookingsCount: number;
      totalBookingsCount: number;
      completionRate: number;
      vendorCancellationCount: number;
      responseRate: number;
      activePenaltyScore: number;
      reputationScore: number;
      tier: ReputationTier;
      breakdown: Record<string, unknown>;
    }
  ) {
    const now = new Date();
    const updatedVendor = await tx.vendor.update({
      where: { id: params.vendorId },
      data: {
        reputationScore: params.reputationScore,
        reputationTier: params.tier,
        reputationUpdatedAt: now,
      },
      select: {
        id: true,
        businessName: true,
        slug: true,
        averageRating: true,
        reviewCount: true,
        reputationScore: true,
        reputationTier: true,
        reputationUpdatedAt: true,
      },
    });

    const snapshot = await tx.vendorReputationSnapshot.create({
      data: {
        vendorId: params.vendorId,
        averageRating: params.averageRating,
        reviewCount: params.reviewCount,
        completedBookingsCount: params.completedBookingsCount,
        totalBookingsCount: params.totalBookingsCount,
        completionRate: params.completionRate,
        vendorCancellationCount: params.vendorCancellationCount,
        responseRate: params.responseRate,
        activePenaltyScore: params.activePenaltyScore,
        reputationScore: params.reputationScore,
        tier: params.tier,
        breakdown: params.breakdown as Prisma.InputJsonValue,
        computedAt: now,
      },
    });

    return { vendor: updatedVendor, snapshot };
  },

  async listSnapshotsForVendor(vendorId: string, limit: number, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.vendorReputationSnapshot.findMany({
      where: { vendorId },
      orderBy: { computedAt: 'desc' },
      take: limit,
    });
  },
};
