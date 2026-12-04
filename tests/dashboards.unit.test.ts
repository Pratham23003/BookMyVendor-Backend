import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { VendorEarningStatus } from '../src/generated/prisma/enums.js';
import {
  computeVendorProfileCompleteness,
  summarizeVendorEarnings,
} from '../src/modules/dashboards/dashboards.service.js';

describe('Phase 8.5 — Dashboard Aggregation Unit Tests', () => {
  it('computes vendor profile completeness percent accurately and caps at 100', () => {
    const minimal = computeVendorProfileCompleteness({
      businessName: 'Studio A',
      description: 'Desc',
      logoUrl: null,
      coverImageUrl: null,
      websiteUrl: null,
      phoneVerified: false,
      activeServicesCount: 0,
      portfolioCount: 0,
    });
    assert.equal(minimal, 25);

    const complete = computeVendorProfileCompleteness({
      businessName: 'Studio A',
      description: 'Desc',
      logoUrl: 'https://cdn.example.com/logo.png',
      coverImageUrl: 'https://cdn.example.com/cover.png',
      websiteUrl: 'https://studio.example.com',
      phoneVerified: true,
      activeServicesCount: 2,
      portfolioCount: 3,
    });
    assert.equal(complete, 100);
  });

  it('summarizes vendor earnings by status while excluding REVERSED from active totals', () => {
    const summary = summarizeVendorEarnings([
      {
        status: VendorEarningStatus.PENDING,
        _sum: {
          grossAmountMinor: 100000,
          commissionAmountMinor: 10000,
          netAmountMinor: 90000,
        },
      },
      {
        status: VendorEarningStatus.AVAILABLE,
        _sum: {
          grossAmountMinor: 200000,
          commissionAmountMinor: 20000,
          netAmountMinor: 180000,
        },
      },
      {
        status: VendorEarningStatus.SETTLED,
        _sum: {
          grossAmountMinor: 300000,
          commissionAmountMinor: 30000,
          netAmountMinor: 270000,
        },
      },
      {
        status: VendorEarningStatus.REVERSED,
        _sum: {
          grossAmountMinor: 50000,
          commissionAmountMinor: 5000,
          netAmountMinor: 45000,
        },
      },
    ]);

    assert.equal(summary.grossAmountMinor, 600000);
    assert.equal(summary.commissionAmountMinor, 60000);
    assert.equal(summary.netAmountMinor, 540000);
    assert.equal(summary.pendingMinor, 90000);
    assert.equal(summary.availableMinor, 180000);
    assert.equal(summary.settledMinor, 270000);
    assert.equal(summary.reversedMinor, 45000);
  });
});
