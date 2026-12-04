import {
  AccountStatus,
  BookingStatus,
  VendorEarningStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
  VerificationApplicationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { enforcementService } from '../enforcement/enforcement.service.js';
import { vendorsService } from '../vendors/vendors.service.js';
import { verificationService } from '../verification/verification.service.js';
import { dashboardsRepository } from './dashboards.repository.js';

export function computeVendorProfileCompleteness(input: {
  businessName: string;
  description: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  websiteUrl: string | null;
  phoneVerified: boolean;
  activeServicesCount: number;
  portfolioCount: number;
}): number {
  let score = 25; // Base onboarding fields completed
  if (input.logoUrl) score += 15;
  if (input.coverImageUrl) score += 10;
  if (input.websiteUrl) score += 5;
  if (input.phoneVerified) score += 15;
  if (input.activeServicesCount > 0) score += 15;
  if (input.portfolioCount > 0) score += 15;
  return Math.min(100, score);
}

export function summarizeVendorEarnings(
  rows: Array<{
    status: VendorEarningStatus;
    _sum: {
      grossAmountMinor: number | null;
      commissionAmountMinor: number | null;
      netAmountMinor: number | null;
    };
  }>
) {
  const summary = {
    grossAmountMinor: 0,
    commissionAmountMinor: 0,
    netAmountMinor: 0,
    pendingMinor: 0,
    availableMinor: 0,
    processingMinor: 0,
    settledMinor: 0,
    reversedMinor: 0,
  };

  for (const row of rows) {
    const gross = row._sum.grossAmountMinor ?? 0;
    const commission = row._sum.commissionAmountMinor ?? 0;
    const net = row._sum.netAmountMinor ?? 0;

    if (row.status !== VendorEarningStatus.REVERSED) {
      summary.grossAmountMinor += gross;
      summary.commissionAmountMinor += commission;
      summary.netAmountMinor += net;
    }

    if (row.status === VendorEarningStatus.PENDING) summary.pendingMinor += net;
    else if (row.status === VendorEarningStatus.AVAILABLE) summary.availableMinor += net;
    else if (row.status === VendorEarningStatus.PROCESSING) summary.processingMinor += net;
    else if (row.status === VendorEarningStatus.SETTLED) summary.settledMinor += net;
    else if (row.status === VendorEarningStatus.REVERSED) summary.reversedMinor += net;
  }

  return summary;
}

export const dashboardsService = {
  async getConsumerDashboard(userId: string) {
    return dashboardsRepository.getConsumerDashboardData(userId);
  },

  async getVendorDashboard(ownerId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found');
    }

    const [vendorData, restrictions] = await Promise.all([
      dashboardsRepository.getVendorDashboardData(vendor.id),
      enforcementService.getActiveRestrictions(vendor.id),
    ]);

    const completenessPercent = computeVendorProfileCompleteness({
      businessName: vendor.businessName,
      description: vendor.description,
      logoUrl: vendor.logoUrl,
      coverImageUrl: vendor.coverImageUrl,
      websiteUrl: vendor.websiteUrl,
      phoneVerified: vendor.phoneVerified,
      activeServicesCount: vendorData.counts.activeServicesCount,
      portfolioCount: vendorData.counts.portfolioCount,
    });

    return {
      profile: {
        id: vendor.id,
        businessName: vendor.businessName,
        slug: vendor.slug,
        verificationStatus: vendor.verificationStatus,
        operationalStatus: vendor.operationalStatus,
        isPublished: vendor.isPublished,
        phoneVerified: vendor.phoneVerified,
        completenessPercent,
      },
      restrictions: {
        hasActiveUnpublication: restrictions.hasActiveUnpublication,
        hasActiveSuspension: restrictions.hasActiveSuspension,
        hasActivePermanentBan: restrictions.hasActivePermanentBan,
        hasActiveBookingRestriction: restrictions.hasActiveBookingRestriction,
        totalRankingPenalty: restrictions.totalRankingPenalty,
      },
      counts: vendorData.counts,
      earningsSummary: summarizeVendorEarnings(vendorData.earningsByStatus),
      reviewStats: {
        averageRating: vendor.averageRating,
        reviewCount: vendor.reviewCount,
        reputationScore: vendor.reputationScore,
        reputationTier: vendor.reputationTier,
      },
      upcomingBookings: vendorData.upcomingBookingsList,
    };
  },

  async getAdminDashboard() {
    const [raw, verificationStorageUsage] = await Promise.all([
      dashboardsRepository.getAdminDashboardData(),
      verificationService.getStorageUsageStats(),
    ]);

    const users = { total: 0, active: 0, suspended: 0, banned: 0 };
    for (const row of raw.usersByStatus) {
      users.total += row._count.id;
      if (row.status === AccountStatus.ACTIVE) users.active += row._count.id;
      else if (row.status === AccountStatus.SUSPENDED) users.suspended += row._count.id;
      else if (row.status === AccountStatus.BANNED) users.banned += row._count.id;
    }

    const vendors = {
      total: 0,
      verified: 0,
      published: raw.publishedVendors,
      suspended: 0,
      banned: 0,
    };
    for (const row of raw.vendorsByStatus) {
      vendors.total += row._count.id;
      if (row.verificationStatus === VendorVerificationStatus.VERIFIED) {
        vendors.verified += row._count.id;
      }
      if (row.operationalStatus === VendorOperationalStatus.SUSPENDED) {
        vendors.suspended += row._count.id;
      }
      if (row.operationalStatus === VendorOperationalStatus.BANNED) {
        vendors.banned += row._count.id;
      }
    }

    const verifications = {
      draft: 0,
      pendingReview: 0,
      approved: 0,
      rejected: 0,
    };
    for (const row of raw.verificationsByStatus) {
      if (row.status === VerificationApplicationStatus.DRAFT) {
        verifications.draft += row._count.id;
      } else if (row.status === VerificationApplicationStatus.PENDING_REVIEW) {
        verifications.pendingReview += row._count.id;
      } else if (row.status === VerificationApplicationStatus.APPROVED) {
        verifications.approved += row._count.id;
      } else if (row.status === VerificationApplicationStatus.REJECTED) {
        verifications.rejected += row._count.id;
      }
    }

    const bookings = {
      total: 0,
      pendingApproval: 0,
      awaitingPayment: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      expired: 0,
    };
    for (const row of raw.bookingsByStatus) {
      bookings.total += row._count.id;
      if (row.status === BookingStatus.PENDING_APPROVAL) bookings.pendingApproval += row._count.id;
      else if (row.status === BookingStatus.AWAITING_PAYMENT) bookings.awaitingPayment += row._count.id;
      else if (row.status === BookingStatus.CONFIRMED || row.status === BookingStatus.IN_PROGRESS) {
        bookings.confirmed += row._count.id;
      } else if (row.status === BookingStatus.COMPLETED) bookings.completed += row._count.id;
      else if (row.status === BookingStatus.CANCELLED) bookings.cancelled += row._count.id;
      else if (row.status === BookingStatus.EXPIRED) bookings.expired += row._count.id;
    }

    return {
      users,
      vendors,
      verifications,
      bookings,
      payments: {
        succeededCount: raw.paymentsSucceededAgg._count.id,
        totalCollectedMinor: raw.paymentsSucceededAgg._sum.amountMinor ?? 0,
        refundedCount: raw.refundsSucceededAgg._count.id,
        totalRefundedMinor: raw.refundsSucceededAgg._sum.amountMinor ?? 0,
      },
      trustAndSafety: {
        pendingDisputes: raw.pendingDisputes,
        pendingReports: raw.pendingReports,
        pendingAppeals: raw.pendingAppeals,
      },
      recentAdminActivity: raw.recentAdminActivity,
      verificationStorageUsage,
    };
  },
};
