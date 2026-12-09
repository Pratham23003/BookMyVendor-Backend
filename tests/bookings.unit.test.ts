import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CancellationPolicyType } from '../src/generated/prisma/enums.js';
import {
  computeCancellationRefund,
  computePaymentDeadline,
  computeVendorApprovalDeadline,
} from '../src/modules/bookings/bookings.policies.js';

describe('Phase 6.2 — Booking Deadlines & Cancellation Matrix Unit Tests', () => {
  it('computes 24h vendor approval and tiered payment deadlines clamped to serviceStartAt', () => {
    const base = new Date('2026-12-10T10:00:00.000Z');
    const veryFarService = new Date('2026-12-30T10:00:00.000Z'); // 20d -> 48h
    const farService = new Date('2026-12-20T10:00:00.000Z'); // 10d -> 24h
    const midService = new Date('2026-12-12T10:00:00.000Z'); // 2d -> 6h
    const shortService = new Date('2026-12-10T20:00:00.000Z'); // 10h -> 30m
    const nearService = new Date('2026-12-10T10:20:00.000Z'); // 20m -> clamped

    assert.equal(
      computeVendorApprovalDeadline(base, farService).toISOString(),
      '2026-12-11T10:00:00.000Z'
    );
    assert.equal(
      computeVendorApprovalDeadline(base, nearService).toISOString(),
      nearService.toISOString()
    );
    assert.equal(
      computePaymentDeadline(base, veryFarService).toISOString(),
      '2026-12-12T10:00:00.000Z'
    );
    assert.equal(
      computePaymentDeadline(base, farService).toISOString(),
      '2026-12-11T10:00:00.000Z'
    );
    assert.equal(
      computePaymentDeadline(base, midService).toISOString(),
      '2026-12-10T16:00:00.000Z'
    );
    assert.equal(
      computePaymentDeadline(base, shortService).toISOString(),
      '2026-12-10T10:30:00.000Z'
    );
    assert.equal(
      computePaymentDeadline(base, nearService).toISOString(),
      nearService.toISOString()
    );
  });

  it('implements exact Flexible, Moderate, Strict, Vendor, and Unpaid cancellation refund rules', () => {
    const start = new Date('2026-12-30T10:00:00.000Z');
    const daysBefore = (days: number) =>
      new Date(start.getTime() - days * 24 * 60 * 60 * 1000);

    // Unpaid booking -> 0%
    assert.deepEqual(
      computeCancellationRefund({
        policy: CancellationPolicyType.FLEXIBLE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(20),
        netPaidMinor: 0,
      }),
      { refundPercentage: 0, refundableAmountMinor: 0 }
    );

    // Vendor cancellation -> 100%
    assert.deepEqual(
      computeCancellationRefund({
        policy: CancellationPolicyType.STRICT,
        initiatorRole: 'VENDOR',
        serviceStartAt: start,
        cancelledAt: daysBefore(1),
        netPaidMinor: 100000,
      }),
      { refundPercentage: 100, refundableAmountMinor: 100000 }
    );

    // >= 14 days
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.FLEXIBLE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(15),
        netPaidMinor: 100000,
      }).refundPercentage,
      100
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.MODERATE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(15),
        netPaidMinor: 100000,
      }).refundPercentage,
      100
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.STRICT,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(15),
        netPaidMinor: 100000,
      }).refundPercentage,
      50
    );

    // 7 to <14 days
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.FLEXIBLE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(10),
        netPaidMinor: 100000,
      }).refundPercentage,
      100
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.MODERATE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(10),
        netPaidMinor: 100000,
      }).refundPercentage,
      50
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.STRICT,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(10),
        netPaidMinor: 100000,
      }).refundPercentage,
      25
    );

    // 2 to <7 days
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.FLEXIBLE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(3),
        netPaidMinor: 100000,
      }).refundPercentage,
      50
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.MODERATE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(3),
        netPaidMinor: 100000,
      }).refundPercentage,
      25
    );
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.STRICT,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(3),
        netPaidMinor: 100000,
      }).refundPercentage,
      0
    );

    // < 48h
    assert.equal(
      computeCancellationRefund({
        policy: CancellationPolicyType.FLEXIBLE,
        initiatorRole: 'CONSUMER',
        serviceStartAt: start,
        cancelledAt: daysBefore(1),
        netPaidMinor: 100000,
      }).refundPercentage,
      0
    );
  });
});
