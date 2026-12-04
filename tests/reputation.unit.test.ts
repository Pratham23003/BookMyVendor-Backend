import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeVendorRanking } from '../src/modules/discovery/discovery.ranking.js';
import { computeReputationBreakdown } from '../src/modules/reputation/reputation.scoring.js';

describe('Phase 8.2 — Reputation & Ranking Unit Tests', () => {
  it('assigns neutral 50 baseline and NEW tier for cold-start vendors without inflating 1-review accounts', () => {
    const coldStart = computeReputationBreakdown({
      averageRating: 0,
      reviewCount: 0,
      completedBookingsCount: 0,
      vendorCancelledCount: 0,
      expiredApprovalCount: 0,
      totalBookingsCount: 0,
      respondedEnquiriesCount: 0,
      totalEnquiriesCount: 0,
      activePenaltyScore: 0,
    });
    assert.equal(coldStart.reputationScore, 50);
    assert.equal(coldStart.tier, 'NEW');

    const oneReviewOnly = computeReputationBreakdown({
      averageRating: 5,
      reviewCount: 1,
      completedBookingsCount: 1,
      vendorCancelledCount: 0,
      expiredApprovalCount: 0,
      totalBookingsCount: 1,
      respondedEnquiriesCount: 1,
      totalEnquiriesCount: 1,
      activePenaltyScore: 0,
    });
    assert.ok(oneReviewOnly.reputationScore > 50);
    assert.ok(oneReviewOnly.reputationScore < 70);
    assert.equal(oneReviewOnly.tier, 'BRONZE');
  });

  it('awards TOP_RATED to established clean vendors and deducts active penalties', () => {
    const cleanTop = computeReputationBreakdown({
      averageRating: 4.9,
      reviewCount: 8,
      completedBookingsCount: 10,
      vendorCancelledCount: 0,
      expiredApprovalCount: 0,
      totalBookingsCount: 10,
      respondedEnquiriesCount: 12,
      totalEnquiriesCount: 12,
      activePenaltyScore: 0,
    });
    assert.ok(cleanTop.reputationScore >= 85);
    assert.equal(cleanTop.tier, 'TOP_RATED');

    const penalizedTop = computeReputationBreakdown({
      averageRating: 4.9,
      reviewCount: 8,
      completedBookingsCount: 10,
      vendorCancelledCount: 0,
      expiredApprovalCount: 0,
      totalBookingsCount: 10,
      respondedEnquiriesCount: 12,
      totalEnquiriesCount: 12,
      activePenaltyScore: 15,
    });
    assert.equal(
      Math.round((cleanTop.reputationScore - penalizedTop.reputationScore) * 100) /
        100,
      15
    );
    assert.notEqual(penalizedTop.tier, 'TOP_RATED');
  });

  it('incorporates reputationScore into discovery weighted ranking', () => {
    const shared = {
      businessName: 'Starlight Events',
      description: 'Corporate and wedding event production.',
      logoUrl: 'https://example.com/logo.png',
      coverImageUrl: null,
      websiteUrl: null,
      socialLinks: null,
      phoneVerified: true,
      services: [
        {
          name: 'Full Production',
          description: 'Stage and AV',
          category: { name: 'Production' },
        },
      ],
      portfolios: [{ _count: { media: 2 } }],
      activeRankingPenalty: 0,
    };

    const highRep = computeVendorRanking({ ...shared, reputationScore: 92 });
    const lowRep = computeVendorRanking({ ...shared, reputationScore: 30 });
    assert.ok(highRep.totalScore > lowRep.totalScore);
  });
});
