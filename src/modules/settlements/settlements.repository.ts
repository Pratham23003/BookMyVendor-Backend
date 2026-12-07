import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  SettlementStatus,
  VendorEarningStatus,
} from '../../generated/prisma/enums.js';
import type {
  ListEarningsQuery,
  ListSettlementsQuery,
} from './settlements.validator.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

const settlementInclude = {
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
    },
  },
  initiatedBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  earnings: {
    orderBy: { earnedAt: 'asc' as const },
    include: {
      booking: {
        select: {
          id: true,
          bookingReference: true,
          status: true,
          completedAt: true,
        },
      },
    },
  },
  attempts: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.SettlementInclude;

export const settlementsRepository = {
  async lockVendor(tx: Prisma.TransactionClient, vendorId: string) {
    await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendorId} FOR UPDATE`;
  },

  async lockSettlement(tx: Prisma.TransactionClient, settlementId: string) {
    await tx.$queryRaw`SELECT id FROM "settlement" WHERE id = ${settlementId} FOR UPDATE`;
  },

  async findPlatformSettings(tx?: DbClient) {
    const client = tx ?? prisma;
    return client.platformSettings.findUnique({
      where: { id: 'default' },
    });
  },

  async ensurePlatformSettings(tx?: DbClient) {
    const client = tx ?? prisma;
    return client.platformSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        commissionRateBps: 1000,
        vendorSecurityDepositMinor: 0,
        lateCancellationRefundPct: 75,
      },
      update: {},
    });
  },

  async updatePlatformSettings(
    input: {
      commissionRateBps?: number | undefined;
      vendorSecurityDepositMinor?: number | undefined;
      lateCancellationRefundPct?: number | undefined;
    },
    updatedById: string,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.platformSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        commissionRateBps: input.commissionRateBps ?? 1000,
        vendorSecurityDepositMinor: input.vendorSecurityDepositMinor ?? 0,
        lateCancellationRefundPct: input.lateCancellationRefundPct ?? 75,
        updatedById,
      },
      update: {
        ...(input.commissionRateBps !== undefined
          ? { commissionRateBps: input.commissionRateBps }
          : {}),
        ...(input.vendorSecurityDepositMinor !== undefined
          ? { vendorSecurityDepositMinor: input.vendorSecurityDepositMinor }
          : {}),
        ...(input.lateCancellationRefundPct !== undefined
          ? { lateCancellationRefundPct: input.lateCancellationRefundPct }
          : {}),
        updatedById,
      },
    });
  },

  async findEarningByBookingId(bookingId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.vendorEarning.findUnique({
      where: { bookingId },
    });
  },

  async listEarnings(query: ListEarningsQuery, tx?: DbClient) {
    const client = tx ?? prisma;
    const where: Prisma.VendorEarningWhereInput = {
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [items, total, grouped] = await Promise.all([
      client.vendorEarning.findMany({
        where,
        orderBy: [{ earnedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
        include: {
          booking: {
            select: {
              id: true,
              bookingReference: true,
              status: true,
              serviceStartAt: true,
              completedAt: true,
            },
          },
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
            },
          },
        },
      }),
      client.vendorEarning.count({ where }),
      client.vendorEarning.groupBy({
        by: ['status'],
        where: query.vendorId ? { vendorId: query.vendorId } : {},
        _sum: {
          grossAmountMinor: true,
          commissionAmountMinor: true,
          netAmountMinor: true,
        },
        _count: {
          _all: true,
        },
      }),
    ]);

    return {
      items,
      total,
      grouped,
    };
  },

  async findAvailableEarningsForVendor(
    vendorId: string,
    earningIds?: string[],
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.vendorEarning.findMany({
      where: {
        vendorId,
        status: VendorEarningStatus.AVAILABLE,
        ...(earningIds && earningIds.length > 0
          ? { id: { in: earningIds } }
          : {}),
      },
      orderBy: [{ earnedAt: 'asc' }, { createdAt: 'asc' }],
    });
  },

  async findSettlementById(settlementId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.settlement.findUnique({
      where: { id: settlementId },
      include: settlementInclude,
    });
  },

  async findSettlementByIdempotencyKey(
    vendorId: string,
    idempotencyKey: string,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.settlement.findUnique({
      where: {
        vendorId_idempotencyKey: {
          vendorId,
          idempotencyKey,
        },
      },
      include: settlementInclude,
    });
  },

  async findSettlementByProviderPayoutId(
    providerPayoutId: string,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.settlement.findUnique({
      where: { providerPayoutId },
      include: settlementInclude,
    });
  },

  async listSettlements(query: ListSettlementsQuery, tx?: DbClient) {
    const client = tx ?? prisma;
    const where: Prisma.SettlementWhereInput = {
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      client.settlement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: query.limit,
        include: settlementInclude,
      }),
      client.settlement.count({ where }),
    ]);

    return {
      items,
      total,
    };
  },

  async updateSettlementStatus(
    settlementId: string,
    data: {
      status: SettlementStatus;
      processedAt?: Date;
      completedAt?: Date;
      failedAt?: Date;
      failureReason?: string | null;
    },
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.settlement.update({
      where: { id: settlementId },
      data,
    });
  },
};
