import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allocateRefundAcrossPayments } from '../src/modules/refunds/refunds.allocation.js';

describe('Phase 7.2 — Multi-Transaction Refund Allocation Unit Tests', () => {
  it('allocates partial refund across multiple payments without exceeding any payment balance', () => {
    const slices = allocateRefundAcrossPayments(1250000, [
      {
        id: 'pay-adv',
        provider: 'dev-test',
        providerPaymentId: 'pp_1',
        amountMinor: 1000000,
        alreadyAllocatedMinor: 0,
        currency: 'INR',
      },
      {
        id: 'pay-bal',
        provider: 'dev-test',
        providerPaymentId: 'pp_2',
        amountMinor: 1500000,
        alreadyAllocatedMinor: 0,
        currency: 'INR',
      },
    ]);

    assert.deepEqual(
      slices.map((s) => ({ paymentId: s.paymentId, amountMinor: s.amountMinor })),
      [
        { paymentId: 'pay-adv', amountMinor: 1000000 },
        { paymentId: 'pay-bal', amountMinor: 250000 },
      ]
    );
  });

  it('respects already-allocated amounts and skips exhausted payments', () => {
    const slices = allocateRefundAcrossPayments(500000, [
      {
        id: 'pay-1',
        provider: 'dev-test',
        providerPaymentId: 'pp_1',
        amountMinor: 1000000,
        alreadyAllocatedMinor: 1000000,
        currency: 'INR',
      },
      {
        id: 'pay-2',
        provider: 'dev-test',
        providerPaymentId: 'pp_2',
        amountMinor: 800000,
        alreadyAllocatedMinor: 500000,
        currency: 'INR',
      },
    ]);

    assert.deepEqual(
      slices.map((s) => ({ paymentId: s.paymentId, amountMinor: s.amountMinor })),
      [{ paymentId: 'pay-2', amountMinor: 300000 }]
    );
  });
});
