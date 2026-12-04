import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeCommissionAndNet,
  generateSettlementReference,
} from '../src/modules/settlements/settlements.utils.js';

describe('Phase 7.3 — Commission & Settlement Unit Tests', () => {
  it('computes commission and net vendor earning accurately in minor units', () => {
    const res = computeCommissionAndNet(100_000, 1000); // 10.00%
    assert.equal(res.grossAmountMinor, 100_000);
    assert.equal(res.commissionRateBps, 1000);
    assert.equal(res.commissionAmountMinor, 10_000);
    assert.equal(res.netAmountMinor, 90_000);
  });

  it('rounds fractional minor units cleanly and clamps out-of-range inputs', () => {
    const rounded = computeCommissionAndNet(1005, 1250); // 12.5% of 1005 = 125.625 -> 126
    assert.equal(rounded.commissionAmountMinor, 126);
    assert.equal(rounded.netAmountMinor, 879);

    const zeroGross = computeCommissionAndNet(-500, 1000);
    assert.equal(zeroGross.grossAmountMinor, 0);
    assert.equal(zeroGross.commissionAmountMinor, 0);
    assert.equal(zeroGross.netAmountMinor, 0);

    const zeroRate = computeCommissionAndNet(50_000, 0);
    assert.equal(zeroRate.commissionAmountMinor, 0);
    assert.equal(zeroRate.netAmountMinor, 50_000);
  });

  it('generates unique settlement references with STL-YYYYMMDD-XXXXXXXX format', () => {
    const ref1 = generateSettlementReference();
    const ref2 = generateSettlementReference();
    assert.match(ref1, /^STL-\d{8}-[0-9A-F]{8}$/);
    assert.notEqual(ref1, ref2);
  });
});
