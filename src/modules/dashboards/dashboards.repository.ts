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
  VendorOperationalStatus,
  VendorVerificationStatus,
  VerificationApplicationStatus,
} from '../../generated/prisma/enums.js';

export const dashboardsRepository = {
  async getConsumerDashboardData(userId: string) {
    const now = new Date();

    const [
      activeEnquiries,
      pendingQuotations,
      bookingsAwaitingApproval,
      bookingsAwaitingPayment,
      upcomingConfirmedBookings,
      completedBookings,
      savedVendorsCount,
      unreadNotificationsCount,
      awaitingAdvanceAgg,
      remainingBalanceAgg,
      upcomingBookings,
      recentConversations,
      recentNotifications,
      savedVendors,
    ] = await Promise.all([
      prisma.enquiry.count({
        where: {
          consumerId: userId,
          status: { in: [EnquiryStatus.OPEN, EnquiryStatus.IN_DISCUSSION] },
        },
      }),
      prisma.quotation.count({
        where: {
          consumerId: userId,
          status: QuotationStatus.SENT,
          expiresAt: { gt: now },
        },
      }),
      prisma.booking.count({
        where: {
          consumerId: userId,
          status: BookingStatus.PENDING_APPROVAL,
        },
      }),
      prisma.booking.count({
        where: {
          consumerId: userId,
          status: BookingStatus.AWAITING_PAYMENT,
        },
      }),
      prisma.booking.count({
        where: {
          consumerId: userId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
          serviceStartAt: { gte: now },
        },
      }),
      prisma.booking.count({
        where: {
          consumerId: userId,
          status: BookingStatus.COMPLETED,
        },
      }),
      prisma.savedVendor.count({ where: { userId } }),
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.booking.aggregate({
        where: {
          consumerId: userId,
          status: BookingStatus.AWAITING_PAYMENT,
        },
        _count: { id: true },
        _sum: { requiredAdvanceMinor: true },
      }),
      prisma.booking.aggregate({
        where: {
          consumerId: userId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
          remainingBalanceMinor: { gt: 0 },
        },
        _count: { id: true },
        _sum: { remainingBalanceMinor: true },
      }),
      prisma.booking.findMany({
        where: {
          consumerId: userId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
          serviceStartAt: { gte: now },
        },
        orderBy: { serviceStartAt: 'asc' },
        take: 5,
        select: {
          id: true,
          bookingReference: true,
          status: true,
          paymentStatus: true,
          serviceStartAt: true,
          totalAmountMinor: true,
          currency: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              city: true,
              state: true,
            },
          },
        },
      }),
      prisma.conversation.findMany({
        where: { consumerId: userId },
        orderBy: { lastMessageAt: 'desc' },
        take: 5,
        select: {
          id: true,
          enquiryId: true,
          lastMessageAt: true,
          lastMessagePreview: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
            },
          },
        },
      }),
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          category: true,
          type: true,
          title: true,
          body: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.savedVendor.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              city: true,
              state: true,
              logoUrl: true,
              averageRating: true,
              reviewCount: true,
              isPublished: true,
              verificationStatus: true,
              operationalStatus: true,
            },
          },
        },
      }),
    ]);

    return {
      counts: {
        activeEnquiries,
        pendingQuotations,
        bookingsAwaitingApproval,
        bookingsAwaitingPayment,
        upcomingConfirmedBookings,
        completedBookings,
        savedVendorsCount,
        unreadNotificationsCount,
      },
      paymentObligations: {
        awaitingAdvanceCount: awaitingAdvanceAgg._count.id,
        totalAwaitingAdvanceMinor: awaitingAdvanceAgg._sum.requiredAdvanceMinor ?? 0,
        remainingBalanceBookingsCount: remainingBalanceAgg._count.id,
        totalRemainingBalanceMinor: remainingBalanceAgg._sum.remainingBalanceMinor ?? 0,
      },
      recent: {
        upcomingBookings,
        recentConversations,
        recentNotifications,
        savedVendors,
      },
    };
  },

  async getVendorDashboardData(vendorId: string) {
    const now = new Date();

    const [
      newEnquiries,
      activeConversations,
      outstandingQuotations,
      bookingRequestsRequiringApproval,
      upcomingBookings,
      completedBookings,
      activeServicesCount,
      portfolioCount,
      earningsByStatus,
      upcomingBookingsList,
    ] = await Promise.all([
      prisma.enquiry.count({
        where: {
          vendorId,
          status: EnquiryStatus.OPEN,
        },
      }),
      prisma.conversation.count({
        where: { vendorId },
      }),
      prisma.quotation.count({
        where: {
          vendorId,
          status: QuotationStatus.SENT,
          expiresAt: { gt: now },
        },
      }),
      prisma.booking.count({
        where: {
          vendorId,
          status: BookingStatus.PENDING_APPROVAL,
        },
      }),
      prisma.booking.count({
        where: {
          vendorId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
          serviceStartAt: { gte: now },
        },
      }),
      prisma.booking.count({
        where: {
          vendorId,
          status: BookingStatus.COMPLETED,
        },
      }),
      prisma.service.count({
        where: { vendorId, isActive: true },
      }),
      prisma.portfolio.count({
        where: { vendorId },
      }),
      prisma.vendorEarning.groupBy({
        by: ['status'],
        where: { vendorId },
        _sum: {
          grossAmountMinor: true,
          commissionAmountMinor: true,
          netAmountMinor: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          vendorId,
          status: { in: [BookingStatus.PENDING_APPROVAL, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS] },
        },
        orderBy: { serviceStartAt: 'asc' },
        take: 5,
        select: {
          id: true,
          bookingReference: true,
          status: true,
          paymentStatus: true,
          serviceStartAt: true,
          totalAmountMinor: true,
          currency: true,
        },
      }),
    ]);

    return {
      counts: {
        newEnquiries,
        activeConversations,
        outstandingQuotations,
        bookingRequestsRequiringApproval,
        upcomingBookings,
        completedBookings,
        activeServicesCount,
        portfolioCount,
      },
      earningsByStatus,
      upcomingBookingsList,
    };
  },

  async getAdminDashboardData() {
    const [
      usersByStatus,
      vendorsByStatus,
      publishedVendors,
      verificationsByStatus,
      bookingsByStatus,
      paymentsSucceededAgg,
      refundsSucceededAgg,
      pendingDisputes,
      pendingReports,
      pendingAppeals,
      recentAdminActivity,
    ] = await Promise.all([
      prisma.user.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      prisma.vendor.groupBy({
        by: ['operationalStatus', 'verificationStatus'],
        _count: { id: true },
      }),
      prisma.vendor.count({
        where: {
          isPublished: true,
          verificationStatus: VendorVerificationStatus.VERIFIED,
          operationalStatus: VendorOperationalStatus.ACTIVE,
        },
      }),
      prisma.vendorVerification.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      prisma.booking.groupBy({
        by: ['status'],
        _count: { id: true },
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
        _count: { id: true },
        _sum: { amountMinor: true },
      }),
      prisma.refund.aggregate({
        where: { status: RefundStatus.SUCCEEDED },
        _count: { id: true },
        _sum: { amountMinor: true },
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
      prisma.contentReport.count({
        where: {
          status: { in: [ReportStatus.OPEN, ReportStatus.UNDER_REVIEW] },
        },
      }),
      prisma.enforcementAppeal.count({
        where: {
          status: { in: [AppealStatus.PENDING, AppealStatus.UNDER_REVIEW] },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          reason: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      usersByStatus,
      vendorsByStatus,
      publishedVendors,
      verificationsByStatus,
      bookingsByStatus,
      paymentsSucceededAgg,
      refundsSucceededAgg,
      pendingDisputes,
      pendingReports,
      pendingAppeals,
      recentAdminActivity,
    };
  },
};

export {
  AccountStatus,
  BookingStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
  VerificationApplicationStatus,
};
