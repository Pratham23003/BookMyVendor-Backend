import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  NotificationCategory,
  SettlementStatus,
  VendorEarningStatus,
} from '../../generated/prisma/enums.js';
import { paymentProviderService } from '../../integrations/payment-provider.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { disputesRepository } from '../disputes/disputes.repository.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { settlementsRepository } from './settlements.repository.js';
import {
  computeCommissionAndNet,
  generateSettlementReference,
} from './settlements.utils.js';
import type {
  CreateSettlementInput,
  ListEarningsQuery,
  ListSettlementsQuery,
  UpdatePlatformSettingsInput,
} from './settlements.validator.js';

function summarizeEarnings(
  grouped: Array<{
    status: VendorEarningStatus;
    _sum: {
      grossAmountMinor: number | null;
      commissionAmountMinor: number | null;
      netAmountMinor: number | null;
    };
    _count: { _all: number };
  }>
) {
  const summary = {
    availableNetMinor: 0,
    processingNetMinor: 0,
    settledNetMinor: 0,
    reversedNetMinor: 0,
    totalGrossMinor: 0,
    totalCommissionMinor: 0,
    totalNetMinor: 0,
    countsByStatus: {
      PENDING: 0,
      AVAILABLE: 0,
      PROCESSING: 0,
      SETTLED: 0,
      REVERSED: 0,
    } as Record<VendorEarningStatus, number>,
  };

  for (const row of grouped) {
    const gross = row._sum.grossAmountMinor ?? 0;
    const commission = row._sum.commissionAmountMinor ?? 0;
    const net = row._sum.netAmountMinor ?? 0;
    summary.countsByStatus[row.status] = row._count._all;

    if (row.status === VendorEarningStatus.AVAILABLE) {
      summary.availableNetMinor += net;
    } else if (row.status === VendorEarningStatus.PROCESSING) {
      summary.processingNetMinor += net;
    } else if (row.status === VendorEarningStatus.SETTLED) {
      summary.settledNetMinor += net;
    } else if (row.status === VendorEarningStatus.REVERSED) {
      summary.reversedNetMinor += net;
    }

    if (row.status !== VendorEarningStatus.REVERSED) {
      summary.totalGrossMinor += gross;
      summary.totalCommissionMinor += commission;
      summary.totalNetMinor += net;
    }
  }

  return summary;
}

export const settlementsService = {
  async getPlatformSettings() {
    return settlementsRepository.ensurePlatformSettings();
  },

  async updatePlatformSettings(
    adminUserId: string,
    input: UpdatePlatformSettingsInput
  ) {
    return prisma.$transaction(async (tx) => {
      const previous = await settlementsRepository.ensurePlatformSettings(tx);
      const updated = await settlementsRepository.updatePlatformSettings(
        input,
        adminUserId,
        tx
      );

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'PLATFORM_SETTINGS_UPDATED',
        targetType: 'PlatformSettings',
        targetId: updated.id,
        previousState: {
          commissionRateBps: previous.commissionRateBps,
          vendorSecurityDepositMinor: previous.vendorSecurityDepositMinor,
          lateCancellationRefundPct: previous.lateCancellationRefundPct,
        },
        newState: {
          commissionRateBps: updated.commissionRateBps,
          vendorSecurityDepositMinor: updated.vendorSecurityDepositMinor,
          lateCancellationRefundPct: updated.lateCancellationRefundPct,
        },
      });

      return updated;
    });
  },

  async recordBookingEarningTx(
    tx: Prisma.TransactionClient,
    params: {
      bookingId: string;
      sourceEvent: 'BOOKING_COMPLETED' | 'CANCELLATION_FORFEITURE';
    }
  ) {
    const existing = await settlementsRepository.findEarningByBookingId(
      params.bookingId,
      tx
    );
    if (existing) {
      return existing;
    }

    const booking = await tx.booking.findUnique({
      where: { id: params.bookingId },
      select: {
        id: true,
        vendorId: true,
        paidAmountMinor: true,
        refundedAmountMinor: true,
        commissionRateBps: true,
        currency: true,
      },
    });

    if (!booking) {
      throw ApiError.notFound('Booking not found for earning calculation');
    }

    const netCollectedMinor = Math.max(
      0,
      booking.paidAmountMinor - booking.refundedAmountMinor
    );
    if (netCollectedMinor <= 0) {
      return null;
    }

    const breakdown = computeCommissionAndNet(
      netCollectedMinor,
      booking.commissionRateBps
    );
    const now = new Date();
    const isZeroNet = breakdown.netAmountMinor === 0;

    return tx.vendorEarning.create({
      data: {
        bookingId: booking.id,
        vendorId: booking.vendorId,
        grossAmountMinor: breakdown.grossAmountMinor,
        commissionRateBps: breakdown.commissionRateBps,
        commissionAmountMinor: breakdown.commissionAmountMinor,
        netAmountMinor: breakdown.netAmountMinor,
        currency: booking.currency,
        status: isZeroNet
          ? VendorEarningStatus.SETTLED
          : VendorEarningStatus.AVAILABLE,
        sourceEvent: params.sourceEvent,
        earnedAt: now,
        settledAt: isZeroNet ? now : null,
      },
    });
  },

  async reverseBookingEarningIfPresentTx(
    tx: Prisma.TransactionClient,
    bookingId: string
  ) {
    const existing = await settlementsRepository.findEarningByBookingId(
      bookingId,
      tx
    );
    if (!existing) {
      return null;
    }
    if (
      existing.status === VendorEarningStatus.PROCESSING ||
      existing.status === VendorEarningStatus.SETTLED
    ) {
      throw ApiError.conflict(
        'Cannot reverse vendor earning that is already in settlement or settled'
      );
    }
    if (existing.status === VendorEarningStatus.REVERSED) {
      return existing;
    }
    return tx.vendorEarning.update({
      where: { id: existing.id },
      data: {
        status: VendorEarningStatus.REVERSED,
      },
    });
  },

  async listVendorEarnings(vendorOwnerId: string, query: ListEarningsQuery) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true, businessName: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const result = await settlementsRepository.listEarnings({
      ...query,
      vendorId: vendor.id,
    });

    return {
      items: result.items,
      summary: summarizeEarnings(result.grouped),
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listAdminEarnings(query: ListEarningsQuery) {
    const result = await settlementsRepository.listEarnings(query);

    return {
      items: result.items,
      summary: summarizeEarnings(result.grouped),
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async createAndInitiateSettlement(
    adminUserId: string,
    input: CreateSettlementInput
  ) {
    const baseIdempotencyKey =
      input.idempotencyKey ?? `settlement:${input.vendorId}:${crypto.randomUUID()}`;
    const provider = paymentProviderService.getActiveProvider();

    return prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.findUnique({
        where: { id: input.vendorId },
        select: { id: true, businessName: true },
      });
      if (!vendor) {
        throw ApiError.notFound('Vendor not found');
      }

      await settlementsRepository.lockVendor(tx, input.vendorId);

      const existing = await settlementsRepository.findSettlementByIdempotencyKey(
        input.vendorId,
        baseIdempotencyKey,
        tx
      );
      if (existing) {
        return {
          settlement: existing,
          idempotentReplay: true,
        };
      }

      const availableEarnings =
        await settlementsRepository.findAvailableEarningsForVendor(
          input.vendorId,
          input.earningIds,
          tx
        );

      if (input.earningIds && input.earningIds.length > 0) {
        const uniqueRequested = new Set(input.earningIds);
        if (availableEarnings.length !== uniqueRequested.size) {
          throw ApiError.conflict(
            'One or more requested earnings are not available for settlement'
          );
        }
      }

      if (availableEarnings.length === 0) {
        throw ApiError.conflict(
          'No available earnings found for this vendor'
        );
      }

      const disputedBookingIds =
        await disputesRepository.findActiveDisputedBookingIds(
          availableEarnings.map((e) => e.bookingId),
          tx
        );
      if (disputedBookingIds.length > 0) {
        throw ApiError.conflict(
          'One or more earnings belong to bookings with active disputes and cannot be settled until resolved'
        );
      }

      const currency = availableEarnings[0]!.currency;
      if (availableEarnings.some((e) => e.currency !== currency)) {
        throw ApiError.conflict(
          'Cannot settle earnings across multiple currencies in a single batch'
        );
      }

      const grossAmountMinor = availableEarnings.reduce(
        (sum, e) => sum + e.grossAmountMinor,
        0
      );
      const commissionAmountMinor = availableEarnings.reduce(
        (sum, e) => sum + e.commissionAmountMinor,
        0
      );
      const netPayoutMinor = availableEarnings.reduce(
        (sum, e) => sum + e.netAmountMinor,
        0
      );

      if (netPayoutMinor <= 0) {
        throw ApiError.conflict('Net payout amount must be greater than zero');
      }

      const settlementId = crypto.randomUUID();
      const settlementReference = generateSettlementReference();
      const payoutResp = await provider.createPayout({
        settlementId,
        settlementReference,
        vendorId: input.vendorId,
        amountMinor: netPayoutMinor,
        currency,
      });

      const now = new Date();
      await tx.settlement.create({
        data: {
          id: settlementId,
          settlementReference,
          vendorId: input.vendorId,
          initiatedById: adminUserId,
          idempotencyKey: baseIdempotencyKey,
          grossAmountMinor,
          commissionAmountMinor,
          netPayoutMinor,
          currency,
          status: SettlementStatus.PROCESSING,
          payoutProvider: payoutResp.provider,
          providerPayoutId: payoutResp.providerPayoutId,
          ...(input.payoutMethodSnapshot
            ? {
                payoutMethodSnapshot:
                  input.payoutMethodSnapshot as Prisma.InputJsonValue,
              }
            : {}),
          notes: input.notes ?? null,
          processedAt: now,
        },
      });

      await tx.settlementAttempt.create({
        data: {
          settlementId,
          provider: payoutResp.provider,
          providerPayoutId: payoutResp.providerPayoutId,
          status: SettlementStatus.PROCESSING,
          requestPayload: {
            vendorId: input.vendorId,
            earningCount: availableEarnings.length,
            netPayoutMinor,
            currency,
          },
          responsePayload: payoutResp.rawResponse as Prisma.InputJsonValue,
        },
      });

      await tx.vendorEarning.updateMany({
        where: {
          id: { in: availableEarnings.map((e) => e.id) },
        },
        data: {
          settlementId,
          status: VendorEarningStatus.PROCESSING,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'SETTLEMENT_INITIATED',
        targetType: 'Settlement',
        targetId: settlementId,
        newState: {
          settlementReference,
          vendorId: input.vendorId,
          grossAmountMinor,
          commissionAmountMinor,
          netPayoutMinor,
          earningIds: availableEarnings.map((e) => e.id),
        },
      });

      const created = await settlementsRepository.findSettlementById(
        settlementId,
        tx
      );

      return {
        settlement: created!,
        idempotentReplay: false,
      };
    });
  },

  async completeSettlementTx(
    tx: Prisma.TransactionClient,
    params: {
      settlementId: string;
      actorUserId?: string;
      providerEventPayload?: Record<string, unknown>;
    }
  ) {
    await settlementsRepository.lockSettlement(tx, params.settlementId);
    const current = await settlementsRepository.findSettlementById(
      params.settlementId,
      tx
    );
    if (!current) {
      throw ApiError.notFound('Settlement not found');
    }

    if (current.status === SettlementStatus.COMPLETED) {
      return {
        settlement: current,
        idempotentReplay: true,
      };
    }

    if (
      current.status !== SettlementStatus.PROCESSING &&
      current.status !== SettlementStatus.PENDING
    ) {
      throw ApiError.conflict(
        `Settlement in status ${current.status} cannot be marked completed`
      );
    }

    const now = new Date();
    await settlementsRepository.updateSettlementStatus(
      current.id,
      {
        status: SettlementStatus.COMPLETED,
        completedAt: now,
      },
      tx
    );

    await tx.vendorEarning.updateMany({
      where: { settlementId: current.id },
      data: {
        status: VendorEarningStatus.SETTLED,
        settledAt: now,
      },
    });

    await tx.settlementAttempt.create({
      data: {
        settlementId: current.id,
        provider: current.payoutProvider,
        providerPayoutId: current.providerPayoutId,
        status: SettlementStatus.COMPLETED,
        ...(params.providerEventPayload
          ? {
              responsePayload:
                params.providerEventPayload as Prisma.InputJsonValue,
            }
          : {}),
      },
    });

    if (params.actorUserId) {
      await auditService.record(tx, {
        actorUserId: params.actorUserId,
        action: 'SETTLEMENT_COMPLETED',
        targetType: 'Settlement',
        targetId: current.id,
        previousState: { status: current.status },
        newState: { status: SettlementStatus.COMPLETED },
      });
    }

    const updated = await settlementsRepository.findSettlementById(current.id, tx);
    return {
      settlement: updated!,
      idempotentReplay: false,
    };
  },

  async failSettlementTx(
    tx: Prisma.TransactionClient,
    params: {
      settlementId: string;
      actorUserId?: string;
      reason?: string;
      providerEventPayload?: Record<string, unknown>;
    }
  ) {
    await settlementsRepository.lockSettlement(tx, params.settlementId);
    const current = await settlementsRepository.findSettlementById(
      params.settlementId,
      tx
    );
    if (!current) {
      throw ApiError.notFound('Settlement not found');
    }

    if (current.status === SettlementStatus.FAILED) {
      return {
        settlement: current,
        idempotentReplay: true,
      };
    }

    if (
      current.status !== SettlementStatus.PROCESSING &&
      current.status !== SettlementStatus.PENDING
    ) {
      throw ApiError.conflict(
        `Settlement in status ${current.status} cannot be marked failed`
      );
    }

    const now = new Date();
    const failureReason = params.reason ?? 'Payout failed';

    await settlementsRepository.updateSettlementStatus(
      current.id,
      {
        status: SettlementStatus.FAILED,
        failedAt: now,
        failureReason,
      },
      tx
    );

    await tx.vendorEarning.updateMany({
      where: { settlementId: current.id },
      data: {
        status: VendorEarningStatus.AVAILABLE,
        settlementId: null,
      },
    });

    await tx.settlementAttempt.create({
      data: {
        settlementId: current.id,
        provider: current.payoutProvider,
        providerPayoutId: current.providerPayoutId,
        status: SettlementStatus.FAILED,
        errorMessage: failureReason,
        ...(params.providerEventPayload
          ? {
              responsePayload:
                params.providerEventPayload as Prisma.InputJsonValue,
            }
          : {}),
      },
    });

    if (params.actorUserId) {
      await auditService.record(tx, {
        actorUserId: params.actorUserId,
        action: 'SETTLEMENT_FAILED',
        targetType: 'Settlement',
        targetId: current.id,
        previousState: { status: current.status },
        newState: { status: SettlementStatus.FAILED, failureReason },
      });
    }

    const updated = await settlementsRepository.findSettlementById(current.id, tx);
    return {
      settlement: updated!,
      idempotentReplay: false,
    };
  },

  async completeSettlement(adminUserId: string, settlementId: string) {
    if (env.NODE_ENV === 'production') {
      throw ApiError.forbidden(
        'Manual settlement completion is disabled in production; settlements must be confirmed via verified provider webhooks'
      );
    }
    const result = await prisma.$transaction((tx) =>
      this.completeSettlementTx(tx, {
        settlementId,
        actorUserId: adminUserId,
      })
    );

    if (!result.idempotentReplay) {
      await notificationsService.notifyUserSafely({
        userId: result.settlement.vendor.ownerId,
        category: NotificationCategory.SETTLEMENT,
        type: 'SETTLEMENT_COMPLETED',
        title: `Settlement ${result.settlement.settlementReference} Completed`,
        body: `Your payout of ${(result.settlement.netPayoutMinor / 100).toFixed(2)} ${result.settlement.currency} has been settled.`,
        actionUrl: `/vendors/me/settlements/${result.settlement.id}`,
        entityType: 'Settlement',
        entityId: result.settlement.id,
      });
    }

    return result;
  },

  async failSettlement(
    adminUserId: string,
    settlementId: string,
    reason?: string
  ) {
    if (env.NODE_ENV === 'production') {
      throw ApiError.forbidden(
        'Manual settlement failure is disabled in production; settlements must be updated via verified provider webhooks'
      );
    }
    return prisma.$transaction((tx) =>
      this.failSettlementTx(tx, {
        settlementId,
        actorUserId: adminUserId,
        reason,
      })
    );
  },

  async listVendorSettlements(
    vendorOwnerId: string,
    query: ListSettlementsQuery
  ) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const result = await settlementsRepository.listSettlements({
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

  async getVendorSettlementById(vendorOwnerId: string, settlementId: string) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const settlement = await settlementsRepository.findSettlementById(settlementId);
    if (!settlement) {
      throw ApiError.notFound('Settlement not found');
    }
    if (settlement.vendorId !== vendor.id) {
      throw ApiError.forbidden('You do not have access to this settlement');
    }

    return settlement;
  },

  async listAdminSettlements(query: ListSettlementsQuery) {
    const result = await settlementsRepository.listSettlements(query);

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

  async getAdminSettlementById(settlementId: string) {
    const settlement = await settlementsRepository.findSettlementById(settlementId);
    if (!settlement) {
      throw ApiError.notFound('Settlement not found');
    }
    return settlement;
  },
};
