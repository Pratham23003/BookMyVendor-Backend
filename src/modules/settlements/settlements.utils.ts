import crypto from 'node:crypto';

export interface CommissionBreakdown {
  grossAmountMinor: number;
  commissionRateBps: number;
  commissionAmountMinor: number;
  netAmountMinor: number;
}

/**
 * Computes platform commission and net vendor earning in minor currency units
 * using integer basis points (10000 bps = 100%).
 */
export function computeCommissionAndNet(
  grossAmountMinor: number,
  commissionRateBps: number
): CommissionBreakdown {
  const safeGross = Math.max(0, Math.trunc(grossAmountMinor));
  const safeBps = Math.max(0, Math.min(10000, Math.trunc(commissionRateBps)));
  const commissionAmountMinor = Math.round((safeGross * safeBps) / 10000);
  const netAmountMinor = Math.max(0, safeGross - commissionAmountMinor);

  return {
    grossAmountMinor: safeGross,
    commissionRateBps: safeBps,
    commissionAmountMinor,
    netAmountMinor,
  };
}

export function generateSettlementReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `STL-${datePart}-${randomPart}`;
}
