import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeQuotationExpiry,
  computeQuotationTotals,
} from '../src/modules/quotations/quotations.pricing.js';

describe('Phase 6.1 — Quotation Pricing & Expiry Unit Tests', () => {
  it('computes line totals, subtotal, total, and remaining balance accurately on backend', () => {
    const totals = computeQuotationTotals({
      items: [
        { title: 'Candid Photo', quantity: 2, unitPriceMinor: 1500000 },
        { title: 'Drone Film', quantity: 1, unitPriceMinor: 1000000 },
      ],
      discountMinor: 500000,
      requiredAdvanceMinor: 1000000,
    });

    assert.equal(totals.items[0]?.lineTotalMinor, 3000000);
    assert.equal(totals.items[1]?.lineTotalMinor, 1000000);
    assert.equal(totals.subtotalMinor, 4000000);
    assert.equal(totals.totalAmountMinor, 3500000);
    assert.equal(totals.remainingBalanceMinor, 2500000);
  });

  it('rejects invalid discount, advance exceeding total, and non-positive items', () => {
    assert.throws(() =>
      computeQuotationTotals({
        items: [{ title: 'Photo', quantity: 1, unitPriceMinor: 100000 }],
        discountMinor: 100000, // leaves 0 total
        requiredAdvanceMinor: 50000,
      })
    );

    assert.throws(() =>
      computeQuotationTotals({
        items: [{ title: 'Photo', quantity: 1, unitPriceMinor: 100000 }],
        discountMinor: 0,
        requiredAdvanceMinor: 150000, // exceeds total
      })
    );

    assert.throws(() =>
      computeQuotationTotals({
        items: [{ title: 'Photo', quantity: 0, unitPriceMinor: 100000 }],
        discountMinor: 0,
        requiredAdvanceMinor: 50000,
      })
    );
  });

  it('clamps quotation expiry to eventStartAt and rejects past eventStartAt', () => {
    const sentAt = new Date('2026-12-10T10:00:00.000Z');
    const farEvent = new Date('2026-12-20T10:00:00.000Z');
    const nearEvent = new Date('2026-12-10T20:00:00.000Z');

    const expFar = computeQuotationExpiry(sentAt, 48, farEvent);
    assert.equal(expFar.toISOString(), '2026-12-12T10:00:00.000Z');

    const expNear = computeQuotationExpiry(sentAt, 48, nearEvent);
    assert.equal(expNear.toISOString(), nearEvent.toISOString());

    assert.throws(() =>
      computeQuotationExpiry(sentAt, 48, new Date('2026-12-09T10:00:00.000Z'))
    );
  });
});
