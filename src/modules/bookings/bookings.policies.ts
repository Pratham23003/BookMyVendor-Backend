import crypto from 'node:crypto';
import { CancellationPolicyType } from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';

export const VENDOR_APPROVAL_WINDOW_HOURS = 24;
export const INITIAL_PAYMENT_WINDOW_MINUTES = 30;
export const PAYMENT_RETRY_WINDOW_MINUTES = 10;
export const DEFAULT_COMMISSION_RATE_BPS = 1000; // 10.00%
export const LATE_CANCELLATION_THRESHOLD_HOURS = 72; // 3 days
export const DEFAULT_LATE_CANCELLATION_REFUND_PCT = 75; // 25% deduction within 3 days

export function generateBookingReference(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BMV-${y}${m}${d}-${rand}`;
}

export function computeVendorApprovalDeadline(
  acceptedAt: Date,
  serviceStartAt: Date
): Date {
  if (serviceStartAt.getTime() <= acceptedAt.getTime()) {
    throw ApiError.conflict(
      'Cannot create booking when scheduled service start time has already passed'
    );
  }
  const candidate = new Date(
    acceptedAt.getTime() + VENDOR_APPROVAL_WINDOW_HOURS * 60 * 60 * 1000
  );
  return candidate.getTime() > serviceStartAt.getTime()
    ? new Date(serviceStartAt.getTime())
    : candidate;
}

export function computePaymentDeadline(
  approvedAt: Date,
  serviceStartAt: Date
): Date {
  const gapMs = serviceStartAt.getTime() - approvedAt.getTime();
  if (gapMs <= 0) {
    throw ApiError.conflict(
      'Cannot approve booking when scheduled service start time has already passed'
    );
  }
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;
  let windowMs: number;
  if (gapMs > 14 * dayMs) {
    windowMs = 48 * hourMs;
  } else if (gapMs > 3 * dayMs) {
    windowMs = 24 * hourMs;
  } else if (gapMs > 1 * dayMs) {
    windowMs = 6 * hourMs;
  } else {
    windowMs = INITIAL_PAYMENT_WINDOW_MINUTES * 60 * 1000;
  }
  const candidate = new Date(approvedAt.getTime() + windowMs);
  return candidate.getTime() > serviceStartAt.getTime()
    ? new Date(serviceStartAt.getTime())
    : candidate;
}

export function computeCancellationRefund(params: {
  policy: CancellationPolicyType;
  initiatorRole: 'CONSUMER' | 'VENDOR' | 'ADMIN';
  serviceStartAt: Date;
  cancelledAt: Date;
  netPaidMinor: number;
  lateCancellationRefundPct?: number;
}): { refundPercentage: number; refundableAmountMinor: number } {
  if (params.netPaidMinor <= 0) {
    return { refundPercentage: 0, refundableAmountMinor: 0 };
  }

  if (params.initiatorRole === 'VENDOR') {
    return {
      refundPercentage: 100,
      refundableAmountMinor: params.netPaidMinor,
    };
  }

  const hoursBefore =
    (params.serviceStartAt.getTime() - params.cancelledAt.getTime()) /
    (60 * 60 * 1000);

  const latePct = Math.max(
    0,
    Math.min(
      100,
      Math.trunc(
        params.lateCancellationRefundPct ?? DEFAULT_LATE_CANCELLATION_REFUND_PCT
      )
    )
  );

  // > 3 days (72 hours) before event: 100% full refund; <= 3 days: partial refund
  const refundPercentage =
    hoursBefore > LATE_CANCELLATION_THRESHOLD_HOURS ? 100 : latePct;

  const refundableAmountMinor = Math.floor(
    (params.netPaidMinor * refundPercentage) / 100
  );

  return { refundPercentage, refundableAmountMinor };
}
