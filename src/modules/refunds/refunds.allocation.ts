export interface RefundablePaymentCandidate {
  id: string;
  provider: string;
  providerPaymentId: string | null;
  amountMinor: number;
  alreadyAllocatedMinor: number;
  currency: string;
}

export interface AllocatedRefundSlice {
  paymentId: string;
  provider: string;
  providerPaymentId: string | null;
  amountMinor: number;
  currency: string;
}

/**
 * Allocates `targetRefundMinor` across eligible succeeded payments without
 * exceeding any individual payment's remaining refundable amount.
 */
export function allocateRefundAcrossPayments(
  targetRefundMinor: number,
  payments: RefundablePaymentCandidate[]
): AllocatedRefundSlice[] {
  if (targetRefundMinor <= 0) {
    return [];
  }

  let remaining = targetRefundMinor;
  const slices: AllocatedRefundSlice[] = [];

  for (const payment of payments) {
    if (remaining <= 0) break;
    const available = payment.amountMinor - payment.alreadyAllocatedMinor;
    if (available <= 0) continue;

    const sliceAmount = Math.min(remaining, available);
    slices.push({
      paymentId: payment.id,
      provider: payment.provider,
      providerPaymentId: payment.providerPaymentId,
      amountMinor: sliceAmount,
      currency: payment.currency,
    });
    remaining -= sliceAmount;
  }

  return slices;
}
