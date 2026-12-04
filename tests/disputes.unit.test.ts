import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateDisputeReference,
  isActiveDisputeStatus,
  isBookingDisputable,
  isTerminalDisputeStatus,
} from '../src/modules/disputes/disputes.utils.js';
import {
  createReportBodySchema,
  openDisputeBodySchema,
} from '../src/modules/disputes/disputes.validator.js';

describe('Phase 8.3 — Reports, Disputes & Appeals Unit Tests', () => {
  it('generates unique DSP-YYYYMMDD-XXXXXXXX references and classifies booking/dispute states', () => {
    const ref1 = generateDisputeReference();
    const ref2 = generateDisputeReference();
    assert.match(ref1, /^DSP-\d{8}-[0-9A-F]{8}$/);
    assert.notEqual(ref1, ref2);

    assert.equal(isBookingDisputable('CONFIRMED'), true);
    assert.equal(isBookingDisputable('COMPLETED'), true);
    assert.equal(isBookingDisputable('EXPIRED'), false);

    assert.equal(isActiveDisputeStatus('OPEN'), true);
    assert.equal(isActiveDisputeStatus('AWAITING_EVIDENCE'), true);
    assert.equal(isActiveDisputeStatus('RESOLVED_FAVOR_CONSUMER'), false);

    assert.equal(isTerminalDisputeStatus('RESOLVED_SPLIT'), true);
    assert.equal(isTerminalDisputeStatus('UNDER_REVIEW'), false);
  });

  it('validates report and dispute payloads', () => {
    assert.equal(
      createReportBodySchema.safeParse({
        targetType: 'VENDOR',
        targetId: 'v-123',
        reason: 'OFF_PLATFORM_SOLICITATION',
        description: 'Vendor requested cash transfer outside platform.',
      }).success,
      true
    );

    assert.equal(
      openDisputeBodySchema.safeParse({
        category: 'POOR_QUALITY',
        summary: 'Short summary',
        description: 'Stage lighting failed two hours into the event.',
        disputedAmountMinor: 50_000,
      }).success,
      true
    );

    assert.equal(
      openDisputeBodySchema.safeParse({
        category: 'INVALID_CATEGORY',
        summary: 'Valid summary',
        description: 'Valid description text.',
      }).success,
      false
    );
  });
});
