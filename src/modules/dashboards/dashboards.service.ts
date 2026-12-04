import { prisma } from '../../config/database.js';
import {
  AccountStatus,
  AppealStatus,
  BookingStatus,
  DisputeStatus,
  EnquiryStatus,
  PaymentTransactionStatus,
  QuotationStatus,
  RefundStatus,
  ReportStatus,
  ReviewStatus,
  SettlementStatus,
  VendorEarningStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
  VerificationApplicationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import type { DashboardQuery } from './dashboards.validator.js';

function countsFromGrouped<T extends string>(
  rows: Array<{ status: T; _count: { _all: number } }>,
  allKeys: readonly T[]
): Record<T, number> & { total: number } {
  const counts = {} as Record<T, number>;
  let total = 0;
  for (const key of allKeys) {
    counts[key] = 0;
  }
  for (const row of rows) {
    counts[row.status] = row._count._all;
    total += row._count._all;
  }
  return { ...counts, total };
}

export const dashboardsService = {
  async getConsumerDashboard(userId: string, query: DashboardQuery) {
    const now = new Date();
    const periodStart = new Date(
      now.getTime() - query.periodDays * 24 * 60 * 60 * 1000
    );

    const [
      enquiryGroups,
      quotationGroups,
      activeSentQuotationsCount,
      bookingGroups,
      bookingTotals,
      upcomingConfirmedCount,
      recentBookings,
      savedVendorsCount,
      reviewsSubmittedCount,
      openDisputesCount,
      unreadNotificationsCount,
      periodBookingsCount,
    ] = await Promise.all([
      prisma.enquiry.groupBy({
        by: ['status'],
        where: { consumerId: userId },
        _count: { _all: true },
      }),
      prisma.quotation.groupBy({
        by: ['status'],
        where: { consumerId: userId },
        _count: { _all: true },
      }),
      prisma.quotation.count({
        where: {
          consumerId: userId,
          status: QuotationStatus.SENT,
          expiresAt: { gt: now },
        },
      }),
      prisma.booking.groupBy({
        by: ['status'],
        where: { consumerId: userId },
        _count: { _all: true },
      }),
      prisma.booking.aggregate({
        where: { consumerId: userId },
        _sum: {
          paidAmountMinor: true,
          refundedAmountMinor: true,
        },
      }),
      prisma.booking.count({
        where: {
          consumerId: userId,
          status: {
            in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS],
          },
          serviceStartAt: { gte: now },
        },
      }),
      prisma.booking.findMany({
        where: { consumerId: userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          bookingReference: true,
          status: true,
          paymentStatus: true,
          totalAmountMinor: true,
          paidAmountMinor: true,
          currency: true,
          serviceStartAt: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
            },
          },
        },
      }),
      prisma.savedVendor.count({ where: { userId } }),
      prisma.review.count({ where: { consumerId: userId } }),
      prisma.dispute.count({
        where: {
          OR: [{ openedById: userId }, { respondentId: userId }],
          status: {
            in: [
              DisputeStatus.OPEN,
              DisputeStatus.UNDER_REVIEW,
              DisputeStatus.AWAITING_EVIDENCE,
            ],
          },
        },
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
      prisma.booking.count({
        where: { consumerId: userId, createdAt: { gte: periodStart } },
      }),
    ]);

    const enquiries = countsFromGrouped(
      enquiryGroups,
      Object.values(EnquiryStatus)
    );
    const quotations = countsFromGrouped(
      quotationGroups,
      Object.values(QuotationStatus)
    );
    const bookings = countsFromGrouped(
      bookingGroups,
      Object.values(BookingStatus)
    );

    const totalPaidMinor = bookingTotals._sum.paidAmountMinor ?? 0;
    const totalRefundedMinor = bookingTotals._sum.refundedAmountMinor ?? 0;

    return {
      periodDays: query.periodDays,
      enquiries,
      quotations: {
        ...quotations,
        activeAwaitingResponseCount: activeSentQuotationsCount,
      },
      bookings: {
        ...bookings,
        awaitingPaymentCount: bookings.AWAITING_PAYMENT,
        upcomingConfirmedCount,
        periodBookingsCount,
      },
      payments: {
        totalPaidMinor,
        totalRefundedMinor,
        netSpentMinor: Math.max(0, totalPaidMinor - totalRefundedMinor),
      },
      savedVendorsCount,
      reviewsSubmittedCount,
      openDisputesCount,
      unreadNotificationsCount,
      recentBookings,
    };
  },

  async getVendorDashboard(vendorOwnerId: string, query: DashboardQuery) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: {
        id: true,
        businessName: true,
        slug: true,
        verificationStatus: true,
        isPublished: true,
        operationalStatus: true,
        averageRating: true,
        reviewCount: true,
        reputationScore: true,
        reputationTier: true,
      },
    });

    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const now = new Date();
    const periodStart = new Date(
      now.getTime() - query.periodDays * 24 * 60 * 60 * 1000
    );

    const [
      activeServicesCount,
      portfoliosCount,
      enquiryGroups,
      quotationGroups,
      bookingGroups,
      periodCompletedBookingsCount,
      upcomingBookings,
      earningGroups,
      periodEarningAgg,
      settlementGroups,
      openDisputesCount,
      pendingAppealsCount,
      activePenaltiesCount,
      unreadNotificationsCount,
    ] = await Promise.all([
      prisma.service.count({
        where: { vendorId: vendor.id, isActive: true },
      }),
      prisma.portfolio.count({ where: { vendorId: vendor.id } }),
      prisma.enquiry.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _count: { _all: true },
      }),
      prisma.quotation.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _count: { _all: true },
      }),
      prisma.booking.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _count: { _all: true },
      }),
      prisma.booking.count({
        where: {
          vendorId: vendor.id,
          status: BookingStatus.COMPLETED,
          completedAt: { gte: periodStart },
        },
      }),
      prisma.booking.findMany({
        where: {
          vendorId: vendor.id,
          status: {
            in: [
              BookingStatus.PENDING_APPROVAL,
              BookingStatus.AWAITING_PAYMENT,
              BookingStatus.CONFIRMED,
              BookingStatus.IN_PROGRESS,
            ],
          },
        },
        orderBy: { serviceStartAt: 'asc' },
        take: 5,
        select: {
          id: true,
          bookingReference: true,
          status: true,
          paymentStatus: true,
          totalAmountMinor: true,
          currency: true,
          serviceStartAt: true,
          consumer: {
            select: { id: true, name: true },
          },
        },
      }),
      prisma.vendorEarning.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _sum: {
          grossAmountMinor: true,
          commissionAmountMinor: true,
          netAmountMinor: true,
        },
      }),
      prisma.vendorEarning.aggregate({
        where: {
          vendorId: vendor.id,
          status: { not: VendorEarningStatus.REVERSED },
          earnedAt: { gte: periodStart },
        },
        _sum: { netAmountMinor: true },
      }),
      prisma.settlement.groupBy({
        by: ['status'],
        where: { vendorId: vendor.id },
        _count: { _all: true },
      }),
      prisma.dispute.count({
        where: {
          booking: { vendorId: vendor.id },
          status: {
            in: [
              DisputeStatus.OPEN,
              DisputeStatus.UNDER_REVIEW,
              DisputeStatus.AWAITING_EVIDENCE,
            ],
          },
        },
      }),
      prisma.enforcementAppeal.count({
        where: {
          vendorId: vendor.id,
          status: { in: [AppealStatus.PENDING, AppealStatus.UNDER_REVIEW] },
        },
      }),
      prisma.vendorPenalty.count({
        where: {
          vendorId: vendor.id,
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      prisma.notification.count({
        where: { userId: vendorOwnerId, isRead: false },
      }),
    ]);

    const enquiries = countsFromGrouped(
      enquiryGroups,
      Object.values(EnquiryStatus)
    );
    const quotations = countsFromGrouped(
      quotationGroups,
      Object.values(QuotationStatus)
    );
    const bookings = countsFromGrouped(
      bookingGroups,
      Object.values(BookingStatus)
    );
    const settlements = countsFromGrouped(
      settlementGroups,
      Object.values(SettlementStatus)
    );

    let availableNetMinor = 0;
    let processingNetMinor = 0;
    let settledNetMinor = 0;
    let totalGrossMinor = 0;
    let totalCommissionMinor = 0;

    for (const row of earningGroups) {
      const gross = row._sum.grossAmountMinor ?? 0;
      const commission = row._sum.commissionAmountMinor ?? 0;
      const net = row._sum.netAmountMinor ?? 0;
      if (row.status === VendorEarningStatus.AVAILABLE) {
        availableNetMinor += net;
      } else if (row.status === VendorEarningStatus.PROCESSING) {
        processingNetMinor += net;
      } else if (row.status === VendorEarningStatus.SETTLED) {
        settledNetMinor += net;
      }
      if (row.status !== VendorEarningStatus.REVERSED) {
        totalGrossMinor += gross;
        totalCommissionMinor += commission;
      }
    }

    return {
      periodDays: query.periodDays,
      profile: {
        ...vendor,
        activeServicesCount,
        portfoliosCount,
      },
      enquiries: {
        ...enquiries,
        openActionRequiredCount: enquiries.OPEN,
      },
      quotations,
      bookings: {
        ...bookings,
        pendingApprovalCount: bookings.PENDING_APPROVAL,
        periodCompletedBookingsCount,
      },
      earnings: {
        availableNetMinor,
        processingNetMinor,
        settledNetMinor,
        totalGrossMinor,
        totalCommissionMinor,
        periodNetEarnedMinor: periodEarningAgg._sum.netAmountMinor ?? 0,
      },
      settlements,
      trustAndSafety: {
        openDisputesCount,
        pendingAppealsCount,
        activePenaltiesCount,
      },
      unreadNotificationsCount,
      upcomingBookings,
    };
  },

  async getAdminDashboard(query: DashboardQuery) {
    const now = new Date();
    const periodStart = new Date(
      now.getTime() - query.periodDays * 24 * 60 * 60 * 1000
    );

    const [
      userGroups,
      periodNewUsers,
      totalVendors,
      verifiedVendors,
      publishedVendors,
      suspendedVendors,
      bannedVendors,
      pendingVerificationsCount,
      totalEnquiries,
      totalQuotations,
      bookingGroups,
      periodBookingsCount,
      periodCompletedBookingsCount,
      paymentAgg,
      refundAgg,
      earningGroups,
      settledPayoutAgg,
      openReconciliationCount,
      platformSettings,
      openReportsCount,
      activeDisputesCount,
      pendingAppealsCount,
      hiddenOrRemovedReviewsCount,
    ] = await Promise.all([
      prisma.user.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.user.count({ where: { createdAt: { gte: periodStart } } }),
      prisma.vendor.count(),
      prisma.vendor.count({
        where: { verificationStatus: VendorVerificationStatus.VERIFIED },
      }),
      prisma.vendor.count({ where: { isPublished: true } }),
      prisma.vendor.count({
        where: { operationalStatus: VendorOperationalStatus.SUSPENDED },
      }),
      prisma.vendor.count({
        where: { operationalStatus: VendorOperationalStatus.BANNED },
      }),
      prisma.vendorVerification.count({
        where: {
          status: VerificationApplicationStatus.PENDING_REVIEW,
        },
      }),
      prisma.enquiry.count(),
      prisma.quotation.count(),
      prisma.booking.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.booking.count({ where: { createdAt: { gte: periodStart } } }),
      prisma.booking.count({
        where: {
          status: BookingStatus.COMPLETED,
          completedAt: { gte: periodStart },
        },
      }),
      prisma.payment.aggregate({
        where: {
          status: {
            in: [
              PaymentTransactionStatus.SUCCEEDED,
              PaymentTransactionStatus.PARTIALLY_REFUNDED,
              PaymentTransactionStatus.REFUNDED,
            ],
          },
        },
        _sum: { amountMinor: true },
      }),
      prisma.refund.aggregate({
        where: { status: RefundStatus.SUCCEEDED },
        _sum: { amountMinor: true },
      }),
      prisma.vendorEarning.groupBy({
        by: ['status'],
        _sum: {
          commissionAmountMinor: true,
          netAmountMinor: true,
        },
      }),
      prisma.settlement.aggregate({
        where: { status: SettlementStatus.COMPLETED },
        _sum: { netPayoutMinor: true },
      }),
      prisma.paymentReconciliationRecord.count({
        where: { status: { in: ['OPEN', 'REFUND_REQUIRED'] } },
      }),
      prisma.platformSettings.findUnique({ where: { id: 'default' } }),
      prisma.contentReport.count({
        where: {
          status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] },
        },
      }),
      prisma.dispute.count({
        where: {
          status: {
            in: [
              DisputeStatus.OPEN,
              DisputeStatus.UNDER_REVIEW,
              DisputeStatus.AWAITING_EVIDENCE,
            ],
          },
        },
      }),
      prisma.enforcementAppeal.count({
        where: {
          status: { in: [AppealStatus.PENDING, AppealStatus.UNDER_REVIEW] },
        },
      }),
      prisma.review.count({
        where: {
          status: { in: [ReviewStatus.HIDDEN, ReviewStatus.REMOVED] },
        },
      }),
    ]);

    const usersByStatus = countsFromGrouped(
      userGroups,
      Object.values(AccountStatus)
    );
    const bookingsByStatus = countsFromGrouped(
      bookingGroups,
      Object.values(BookingStatus)
    );

    const gmvPaidMinor = paymentAgg._sum.amountMinor ?? 0;
    const refundedTotalMinor = refundAgg._sum.amountMinor ?? 0;

    let platformCommissionEarnedMinor = 0;
    let vendorNetEarnedMinor = 0;
    let availableToSettleMinor = 0;

    for (const row of earningGroups) {
      if (row.status !== VendorEarningStatus.REVERSED) {
        platformCommissionEarnedMinor += row._sum.commissionAmountMinor ?? 0;
        vendorNetEarnedMinor += row._sum.netAmountMinor ?? 0;
      }
      if (row.status === VendorEarningStatus.AVAILABLE) {
        availableToSettleMinor += row._sum.netAmountMinor ?? 0;
      }
    }

    return {
      periodDays: query.periodDays,
      users: {
        ...usersByStatus,
        periodNewUsers,
      },
      vendors: {
        totalVendors,
        verifiedVendors,
        publishedVendors,
        suspendedVendors,
        bannedVendors,
        pendingVerificationsCount,
      },
      marketplaceFunnel: {
        totalEnquiries,
        totalQuotations,
        bookings: bookingsByStatus,
        periodBookingsCount,
        periodCompletedBookingsCount,
      },
      financials: {
        gmvPaidMinor,
        refundedTotalMinor,
        netCollectedMinor: Math.max(0, gmvPaidMinor - refundedTotalMinor),
        platformCommissionEarnedMinor,
        vendorNetEarnedMinor,
        availableToSettleMinor,
        settledPayoutsMinor: settledPayoutAgg._sum.netPayoutMinor ?? 0,
        openReconciliationCount,
        commissionRateBps: platformSettings?.commissionRateBps ?? 1000,
      },
      moderationAndSupportQueues: {
        pendingVerificationsCount,
        openReportsCount,
        activeDisputesCount,
        pendingAppealsCount,
        hiddenOrRemovedReviewsCount,
      },
    };
  },
};
