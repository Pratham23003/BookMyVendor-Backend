import { apiV1 } from "@/lib/api-client";

export type EnquiryInput = {
  vendorId: string;
  serviceId?: string;
  eventType: string;
  eventStartAt: string;
  eventLocation: string;
  eventCity: string;
  eventState: string;
  requirements: string;
  budgetMinor?: number;
};

export type EnquiryDto = {
  id: string;
  vendorId: string;
  serviceId?: string | null;
  consumerId: string;
  eventType: string;
  eventStartAt: string;
  eventLocation?: string | null;
  eventCity: string;
  eventState: string;
  requirements: string;
  budgetMinor?: number | null;
  currency?: string;
  status: string;
  createdAt?: string;
  vendor?: { id: string; businessName: string; slug: string };
  consumer?: { id: string; name: string };
  service?: { id: string; name: string; startingPriceMinor?: number };
};

export type CreateQuotationInput = {
  serviceId?: string;
  title: string;
  serviceRequirements: string;
  eventStartAt?: string;
  eventLocation?: string;
  eventCity?: string;
  eventState?: string;
  items: Array<{
    title: string;
    description?: string;
    quantity: number;
    unitPriceMinor: number;
  }>;
  discountMinor?: number;
  currency?: string;
  requiredAdvanceMinor: number;
  cancellationPolicy: "FLEXIBLE" | "MODERATE" | "STRICT";
  termsAndConditions?: string;
  validityHours?: number;
};

export type ConversationDto = {
  id: string;
  enquiryId: string;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  enquiry?: {
    id: string;
    eventType: string;
    eventStartAt: string;
    status: string;
  };
  vendor?: { id: string; businessName: string; slug: string };
  consumer?: { id: string; name: string };
};

export type MessageDto = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  sender?: { id: string; name: string };
};

export type QuotationDto = {
  id: string;
  enquiryId: string;
  title: string;
  status: string;
  totalAmountMinor: number;
  requiredAdvanceMinor: number;
  remainingBalanceMinor: number;
  currency: string;
  cancellationPolicy: string;
  vendor?: { id: string; businessName: string; slug: string };
  consumer?: { id: string; name: string };
};

export type BookingDto = {
  id: string;
  bookingReference: string;
  status: string;
  paymentStatus: string;
  totalAmountMinor: number;
  requiredAdvanceMinor: number;
  paidAmountMinor: number;
  currency: string;
  serviceStartAt: string;
  paymentDueAt?: string | null;
  consumerId: string;
  vendor?: { id: string; businessName: string; slug: string };
  consumer?: { id: string; name: string };
};

export type PaymentOrderDto = {
  id: string;
  purpose?: string;
  provider: string;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amountMinor: number;
  currency: string;
  status: string;
  createdAt?: string;
  metadata?: {
    mode?: string;
    keyId?: string;
    orderId?: string;
    amountMinor?: number;
    currency?: string;
    bookingReference?: string;
  } | null;
};

export type RefundTransactionDto = {
  id: string;
  bookingId: string;
  paymentId: string;
  provider: string;
  providerRefundId?: string | null;
  amountMinor: number;
  currency: string;
  status: string;
  reason?: string | null;
  createdAt?: string;
};

export type NotificationDto = {
  id: string;
  category: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
};

export type ReviewDto = {
  id: string;
  bookingId: string;
  vendorId: string;
  rating: number;
  title?: string | null;
  comment: string;
  status: string;
  vendorReply?: string | null;
  vendorRepliedAt?: string | null;
  createdAt: string;
  consumer?: { id: string; name: string; image?: string | null };
  vendor?: { id: string; businessName: string; slug: string };
};

export type VendorReviewsSummaryDto = {
  averageRating: number;
  totalReviews: number;
  ratingCounts?: Record<string, number>;
};

export type ConsumerDashboardDto = {
  periodDays: number;
  enquiries: { total: number };
  quotations: { total: number; activeAwaitingResponseCount: number; activeSentCount?: number };
  bookings: { total: number; upcomingConfirmedCount: number; periodBookingsCount?: number; periodCount?: number };
  payments?: { totalPaidMinor: number; totalRefundedMinor: number; netSpentMinor: number };
  spend?: { totalPaidMinor: number; totalRefundedMinor: number; netSpendMinor: number };
};

export type VendorDashboardDto = {
  periodDays: number;
  profile?: {
    id: string;
    businessName: string;
    verificationStatus: string;
    isPublished: boolean;
  };
  vendor?: {
    id: string;
    businessName: string;
    verificationStatus: string;
    isPublished: boolean;
  };
  bookings: { total: number };
  earnings: {
    availableNetMinor: number;
    settledNetMinor: number;
  };
};

export type PaginationDto = {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
};

export type NotificationPaginationDto = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ListPageParams = {
  page?: number;
  limit?: number;
  status?: string;
  role?: "all" | "consumer" | "vendor";
  unreadOnly?: boolean;
};

function toQueryString(params?: ListPageParams): string {
  if (!params) return "";
  const search = new URLSearchParams();
  if (params.page !== undefined) search.set("page", String(params.page));
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.status) search.set("status", params.status);
  if (params.role) search.set("role", params.role);
  if (params.unreadOnly !== undefined) search.set("unreadOnly", String(params.unreadOnly));
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export function formatMinorInr(amountMinor: number): string {
  return `₹${Math.round(amountMinor / 100).toLocaleString("en-IN")}`;
}

export const workflowApi = {
  saveVendor(vendorId: string) {
    return apiV1<{ saved: boolean }>(`/users/me/saved-vendors/${encodeURIComponent(vendorId)}`, {
      method: "POST",
    });
  },
  unsaveVendor(vendorId: string) {
    return apiV1<{ removed: boolean }>(`/users/me/saved-vendors/${encodeURIComponent(vendorId)}`, {
      method: "DELETE",
    });
  },

  createEnquiry(input: EnquiryInput) {
    return apiV1<EnquiryDto>("/enquiries", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  listConsumerEnquiries(params?: { page?: number; limit?: number; status?: string }) {
    return apiV1<{ items: EnquiryDto[]; pagination?: PaginationDto }>(
      `/enquiries/me${toQueryString(params)}`
    );
  },
  listVendorEnquiries(params?: { page?: number; limit?: number; status?: string }) {
    return apiV1<{ items: EnquiryDto[]; pagination?: PaginationDto }>(
      `/vendors/me/enquiries${toQueryString(params)}`
    );
  },
  cancelEnquiry(enquiryId: string, reason?: string) {
    return apiV1<EnquiryDto>(`/enquiries/${encodeURIComponent(enquiryId)}/cancel`, {
      method: "POST",
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },
  declineEnquiry(enquiryId: string, reason?: string) {
    return apiV1<EnquiryDto>(`/enquiries/${encodeURIComponent(enquiryId)}/decline`, {
      method: "POST",
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },
  createQuotation(enquiryId: string, input: CreateQuotationInput) {
    return apiV1<QuotationDto>(`/enquiries/${encodeURIComponent(enquiryId)}/quotations`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  sendQuotation(quotationId: string) {
    return apiV1<QuotationDto>(`/quotations/${encodeURIComponent(quotationId)}/send`, {
      method: "POST",
    });
  },
  getOrCreateConversation(enquiryId: string) {
    return apiV1<ConversationDto>(`/enquiries/${encodeURIComponent(enquiryId)}/conversation`);
  },
  listConversations() {
    return apiV1<{ items: ConversationDto[] }>("/conversations");
  },
  listMessages(conversationId: string) {
    return apiV1<{ items: MessageDto[] }>(
      `/conversations/${encodeURIComponent(conversationId)}/messages`
    );
  },
  sendMessage(conversationId: string, body: string) {
    return apiV1<MessageDto>(`/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: "POST",
      body: JSON.stringify({
        body,
        clientMessageId:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `msg-${Date.now()}`,
      }),
    });
  },

  listQuotations(params?: {
    page?: number;
    limit?: number;
    role?: "all" | "consumer" | "vendor";
    status?: string;
  }) {
    return apiV1<{ items: QuotationDto[]; pagination?: PaginationDto }>(
      `/quotations/me${toQueryString(params)}`
    );
  },
  acceptQuotation(quotationId: string) {
    return apiV1<Record<string, unknown>>(
      `/quotations/${encodeURIComponent(quotationId)}/accept`,
      { method: "POST" }
    );
  },
  rejectQuotation(quotationId: string, reason?: string) {
    return apiV1<QuotationDto>(`/quotations/${encodeURIComponent(quotationId)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || "Declined by consumer" }),
    });
  },

  listBookings(params?: { page?: number; limit?: number; status?: string }) {
    return apiV1<{ items: BookingDto[]; pagination?: PaginationDto }>(
      `/bookings/me${toQueryString(params)}`
    );
  },
  listVendorBookings(params?: { page?: number; limit?: number; status?: string }) {
    return apiV1<{ items: BookingDto[]; pagination?: PaginationDto }>(
      `/vendors/me/bookings${toQueryString(params)}`
    );
  },
  approveBooking(bookingId: string) {
    return apiV1<BookingDto>(`/bookings/${encodeURIComponent(bookingId)}/approve`, {
      method: "POST",
    });
  },
  rejectBooking(bookingId: string, reason?: string) {
    return apiV1<BookingDto>(`/bookings/${encodeURIComponent(bookingId)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || "Unavailable for selected date" }),
    });
  },
  cancelBooking(bookingId: string, reason?: string) {
    return apiV1<BookingDto>(`/bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || "Cancelled by participant" }),
    });
  },
  markDelivered(bookingId: string) {
    return apiV1<BookingDto>(`/bookings/${encodeURIComponent(bookingId)}/mark-delivered`, {
      method: "POST",
    });
  },
  confirmCompletion(bookingId: string) {
    return apiV1<BookingDto>(`/bookings/${encodeURIComponent(bookingId)}/confirm-completion`, {
      method: "POST",
    });
  },

  initiateAdvancePayment(bookingId: string) {
    return apiV1<PaymentOrderDto>(
      `/bookings/${encodeURIComponent(bookingId)}/payments/advance`,
      { method: "POST", body: JSON.stringify({}) }
    );
  },
  initiateBalancePayment(bookingId: string, amountMinor?: number) {
    return apiV1<PaymentOrderDto>(
      `/bookings/${encodeURIComponent(bookingId)}/payments/balance`,
      { method: "POST", body: JSON.stringify(amountMinor ? { amountMinor } : {}) }
    );
  },
  verifyRazorpayPayment(input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    return apiV1<{ status: string; bookingConfirmed: boolean }>(
      "/payments/razorpay/verify",
      { method: "POST", body: JSON.stringify(input) }
    );
  },
  listBookingPayments(bookingId: string) {
    return apiV1<PaymentOrderDto[]>(`/bookings/${encodeURIComponent(bookingId)}/payments`);
  },
  listBookingRefunds(bookingId: string) {
    return apiV1<RefundTransactionDto[]>(`/bookings/${encodeURIComponent(bookingId)}/refunds`);
  },
  initiateBookingRefunds(bookingId: string, reason?: string) {
    return apiV1<RefundTransactionDto[]>(
      `/bookings/${encodeURIComponent(bookingId)}/refunds`,
      { method: "POST", body: JSON.stringify(reason ? { reason } : {}) }
    );
  },

  createReview(bookingId: string, input: { rating: number; title?: string | undefined; comment: string }) {
    return apiV1<ReviewDto>(
      `/bookings/${encodeURIComponent(bookingId)}/reviews`,
      { method: "POST", body: JSON.stringify(input) }
    );
  },
  listMyConsumerReviews(params?: { page?: number; limit?: number }) {
    return apiV1<{ items: ReviewDto[]; pagination?: NotificationPaginationDto }>(
      `/reviews/me${toQueryString(params)}`
    );
  },
  listVendorReviews(slug: string, params?: { page?: number; limit?: number }) {
    return apiV1<{
      summary: VendorReviewsSummaryDto;
      items: ReviewDto[];
      pagination?: NotificationPaginationDto;
    }>(`/vendors/${encodeURIComponent(slug)}/reviews${toQueryString(params)}`);
  },

  listNotifications(params?: { page?: number; limit?: number; unreadOnly?: boolean }) {
    return apiV1<{
      items: NotificationDto[];
      unreadCount: number;
      pagination?: NotificationPaginationDto;
    }>(`/notifications${toQueryString(params)}`);
  },
  markAllNotificationsRead() {
    return apiV1<Record<string, unknown>>("/notifications/read-all", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },
  getConsumerDashboard(periodDays = 30) {
    return apiV1<ConsumerDashboardDto>(`/dashboards/consumer?periodDays=${periodDays}`);
  },
  getVendorDashboard(periodDays = 30) {
    return apiV1<VendorDashboardDto>(`/dashboards/vendor?periodDays=${periodDays}`);
  },

  requestPhoneOtp() {
    return apiV1<{ phoneNumber: string; expiresAt: string }>(
      "/vendors/me/verification/phone/request-otp",
      { method: "POST" }
    );
  },
  verifyPhoneOtp(otp: string) {
    return apiV1<{ phoneVerified: boolean; phoneVerifiedAt: string }>(
      "/vendors/me/verification/phone/verify-otp",
      { method: "POST", body: JSON.stringify({ otp }) }
    );
  },
};
