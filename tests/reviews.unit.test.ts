import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeRatingSummary } from '../src/modules/reviews/reviews.utils.js';
import {
  createReviewBodySchema,
  moderateReviewBodySchema,
} from '../src/modules/reviews/reviews.validator.js';

describe('Phase 8.1 — Reviews & Ratings Unit Tests', () => {
  it('computes average rating rounded to 2 decimal places and star histogram', () => {
    const empty = computeRatingSummary([]);
    assert.equal(empty.averageRating, 0);
    assert.equal(empty.reviewCount, 0);
    assert.deepEqual(empty.histogram, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });

    const summary = computeRatingSummary([5, 4, 5, 3]);
    assert.equal(summary.reviewCount, 4);
    assert.equal(summary.averageRating, 4.25);
    assert.deepEqual(summary.histogram, { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2 });

    const repeating = computeRatingSummary([5, 4, 5]);
    assert.equal(repeating.averageRating, 4.67);
  });

  it('validates rating bounds (1..5 integer) and moderation payloads', () => {
    assert.equal(
      createReviewBodySchema.safeParse({
        rating: 0,
        comment: 'Too low rating',
      }).success,
      false
    );
    assert.equal(
      createReviewBodySchema.safeParse({
        rating: 6,
        comment: 'Too high rating',
      }).success,
      false
    );
    assert.equal(
      createReviewBodySchema.safeParse({
        rating: 4.5,
        comment: 'Fractional rating',
      }).success,
      false
    );
    assert.equal(
      createReviewBodySchema.safeParse({
        rating: 5,
        title: 'Outstanding team',
        comment: 'Everything went seamlessly.',
      }).success,
      true
    );
    assert.equal(
      moderateReviewBodySchema.safeParse({
        status: 'HIDDEN',
        reason: 'Contains prohibited contact sharing',
      }).success,
      true
    );
  });
});
