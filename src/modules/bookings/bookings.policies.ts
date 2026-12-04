import crypto from 'node:crypto';
import { CancellationPolicyType } from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';

export const VENDOR_APPROVAL_WINDOW_HOURS = 24;
export const INITIAL_PAYMENT_WINDOW_MINUTES = 30;
export const DEFAULT_COMMISSION_RATE_BPS = 1000; // 10.00%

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
  if (serviceStartAt.getTime() <= approvedAt.getTime()) {
    throw ApiError.conflict(
      'Cannot approve booking when scheduled service start time has already passed'
    );
  }
  const candidate = new Date(
    approvedAt.getTime() + INITIAL_PAYMENT_WINDOW_MINUTES * 60 * 1000
  );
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

  let refundPercentage = 0;

  if (hoursBefore >= 14 * 24) {
    refundPercentage =
      params.policy === CancellationPolicyType.STRICT ? 50 : 100;
  } else if (hoursBefore >= 7 * 24) {
    if (params.policy === CancellationPolicyType.FLEXIBLE) {
      refundPercentage = 100;
    } else if (params.policy === CancellationPolicyType.MODERATE) {
      refundPercentage = 50;
    } else {
      refundPercentage = 25;
    }
  } else if (hoursBefore >= 2 * 24) {
    if (params.policy === CancellationPolicyType.FLEXIBLE) {
      refundPercentage = 50;
    } else if (params.policy === CancellationPolicyType.MODERATE) {
      refundPercentage = 25;
    } else {
      refundPercentage = 0;
    }
  } else {
    refundPercentage = 0;
  }

  const refundableAmountMinor = Math.floor(
    (params.netPaidMinor * refundPercentage) / 100
  );

  return { refundPercentage, refundableAmountMinor };
}
