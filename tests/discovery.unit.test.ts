import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computePortfolioCompletenessScore,
  computeProfileCompletenessScore,
  computeSearchRelevanceScore,
  computeVendorRanking,
} from '../src/modules/discovery/discovery.ranking.js';
import { discoverVendorsQuerySchema } from '../src/modules/discovery/discovery.validator.js';

describe('Phase 4 — Discovery Ranking & Validation Unit Tests', () => {
  it('computes neutral search relevance when query is empty', () => {
    const score = computeSearchRelevanceScore({
      businessName: 'Royal Lens Studio',
      description: 'Wedding photography and films',
      services: [],
    });
    assert.equal(score, 50);
  });

  it('ranks exact business name match higher than partial description match', () => {
    const exact = computeSearchRelevanceScore(
      {
        businessName: 'LensCraft',
        description: 'Event services',
        services: [],
      },
      'lenscraft'
    );
    const partial = computeSearchRelevanceScore(
      {
        businessName: 'Studio Alpha',
        description: 'We offer lenscraft style photos',
        services: [],
      },
      'lenscraft'
    );
    assert.ok(exact > partial);
  });

  it('computes profile and portfolio completeness scores accurately', () => {
    const profile = computeProfileCompletenessScore({
      logoUrl: 'https://example.com/logo.png',
      coverImageUrl: 'https://example.com/cover.png',
      websiteUrl: 'https://example.com',
      socialLinks: { instagram: '@royal' },
      description: 'A'.repeat(90),
      phoneVerified: true,
      services: [
        { name: 'S1', description: 'D1', category: { name: 'Photography' } },
        { name: 'S2', description: 'D2', category: { name: 'Videography' } },
      ],
    });
    assert.equal(profile, 100);

    const portfolio = computePortfolioCompletenessScore([
      { _count: { media: 2 } },
      { _count: { media: 2 } },
      { _count: { media: 2 } },
    ]);
    assert.equal(portfolio, 100);
  });

  it('subtracts active ranking penalties from weighted ranking score', () => {
    const baseVendor = {
      businessName: 'Royal Frames',
      description: 'Wedding photography',
      logoUrl: 'https://example.com/logo.png',
      coverImageUrl: null,
      websiteUrl: null,
      socialLinks: null,
      phoneVerified: true,
      services: [
        { name: 'Wedding Photo', description: 'Full day', category: { name: 'Photography' } },
      ],
      portfolios: [{ _count: { media: 3 } }],
    };

    const clean = computeVendorRanking({ ...baseVendor, activeRankingPenalty: 0 });
    const penalized = computeVendorRanking({ ...baseVendor, activeRankingPenalty: 25 });

    assert.equal(clean.totalScore - penalized.totalScore, 25);
  });

  it('validates discovery query parameters and rejects maxPrice < minPrice', () => {
    const parsed = discoverVendorsQuerySchema.parse({
      categories: 'photography,videography',
      minPrice: '10000',
      maxPrice: '50000',
      page: '2',
      limit: '10',
    });
    assert.deepEqual(parsed.categories, ['photography', 'videography']);
    assert.equal(parsed.minPrice, 10000);
    assert.equal(parsed.maxPrice, 50000);

    assert.throws(() =>
      discoverVendorsQuerySchema.parse({
        minPrice: '50000',
        maxPrice: '10000',
      })
    );
  });
});
