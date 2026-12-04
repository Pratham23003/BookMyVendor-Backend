import { ApiError } from '../../utils/ApiError.js';

export interface PricedQuotationItemInput {
  title: string;
  description?: string | null;
  quantity: number;
  unitPriceMinor: number;
}

export interface ComputedQuotationItem extends PricedQuotationItemInput {
  lineTotalMinor: number;
  displayOrder: number;
}

export interface ComputedQuotationTotals {
  items: ComputedQuotationItem[];
  subtotalMinor: number;
  discountMinor: number;
  totalAmountMinor: number;
  requiredAdvanceMinor: number;
  remainingBalanceMinor: number;
}

export function computeQuotationTotals(params: {
  items: PricedQuotationItemInput[];
  discountMinor: number;
  requiredAdvanceMinor: number;
}): ComputedQuotationTotals {
  if (params.items.length === 0) {
    throw ApiError.badRequest('Quotation must contain at least one item');
  }

  let subtotalMinor = 0;
  const computedItems: ComputedQuotationItem[] = params.items.map(
    (item, index) => {
      if (
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isInteger(item.unitPriceMinor) ||
        item.unitPriceMinor <= 0
      ) {
        throw ApiError.badRequest(
          'Quotation items must have positive integer quantity and unitPriceMinor'
        );
      }

      const lineTotalMinor = item.quantity * item.unitPriceMinor;
      if (!Number.isSafeInteger(lineTotalMinor)) {
        throw ApiError.badRequest('Quotation line total exceeds safe integer');
      }

      subtotalMinor += lineTotalMinor;
      if (!Number.isSafeInteger(subtotalMinor)) {
        throw ApiError.badRequest('Quotation subtotal exceeds safe integer');
      }

      return {
        title: item.title,
        description: item.description ?? null,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineTotalMinor,
        displayOrder: index,
      };
    }
  );

  if (
    !Number.isInteger(params.discountMinor) ||
    params.discountMinor < 0 ||
    params.discountMinor >= subtotalMinor
  ) {
    throw ApiError.badRequest(
      'discountMinor must be >= 0 and strictly less than subtotalMinor'
    );
  }

  const totalAmountMinor = subtotalMinor - params.discountMinor;

  if (
    !Number.isInteger(params.requiredAdvanceMinor) ||
    params.requiredAdvanceMinor <= 0 ||
    params.requiredAdvanceMinor > totalAmountMinor
  ) {
    throw ApiError.badRequest(
      'requiredAdvanceMinor must be > 0 and <= totalAmountMinor'
    );
  }

  const remainingBalanceMinor = totalAmountMinor - params.requiredAdvanceMinor;

  return {
    items: computedItems,
    subtotalMinor,
    discountMinor: params.discountMinor,
    totalAmountMinor,
    requiredAdvanceMinor: params.requiredAdvanceMinor,
    remainingBalanceMinor,
  };
}

export function computeQuotationExpiry(
  sentAt: Date,
  validityHours: number,
  eventStartAt: Date
): Date {
  if (eventStartAt.getTime() <= sentAt.getTime()) {
    throw ApiError.badRequest(
      'Cannot send quotation when service start time has already passed'
    );
  }
  const candidate = new Date(sentAt.getTime() + validityHours * 60 * 60 * 1000);
  return candidate.getTime() > eventStartAt.getTime()
    ? new Date(eventStartAt.getTime())
    : candidate;
}
