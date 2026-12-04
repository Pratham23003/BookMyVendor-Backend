export type ReputationTierValue =
  | 'NEW'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'TOP_RATED';

export interface ReputationMetricsInput {
  averageRating: number;
  reviewCount: number;
  completedBookingsCount: number;
  vendorCancelledCount: number;
  expiredApprovalCount: number;
  totalBookingsCount: number;
  respondedEnquiriesCount: number;
  totalEnquiriesCount: number;
  activePenaltyScore: number;
}

export interface ReputationBreakdown {
  ratingScore: number;
  reliabilityScore: number;
  responsivenessScore: number;
  experienceScore: number;
  baseScore: number;
  penaltyDeduction: number;
  completionRate: number;
  responseRate: number;
  reputationScore: number;
  tier: ReputationTierValue;
}

const NEUTRAL_BASELINE = 50;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computeReputationBreakdown(
  input: ReputationMetricsInput
): ReputationBreakdown {
  const safeReviews = Math.max(0, Math.trunc(input.reviewCount));
  const safeAvg = clamp(input.averageRating || 0, 0, 5);
  const safeCompleted = Math.max(0, Math.trunc(input.completedBookingsCount));
  const safeVendorCancelled = Math.max(0, Math.trunc(input.vendorCancelledCount));
  const safeExpired = Math.max(0, Math.trunc(input.expiredApprovalCount));
  const safeEnquiriesTotal = Math.max(0, Math.trunc(input.totalEnquiriesCount));
  const safeEnquiriesResponded = Math.min(
    safeEnquiriesTotal,
    Math.max(0, Math.trunc(input.respondedEnquiriesCount))
  );
  const safePenalty = Math.max(0, input.activePenaltyScore || 0);

  // 1. Rating component (45% weight), smoothed from neutral 50 over first 5 reviews
  const reviewConfidence = Math.min(1, safeReviews / 5);
  const rawRatingScore = safeReviews === 0 ? NEUTRAL_BASELINE : (safeAvg / 5) * 100;
  const ratingScore = round2(
    (1 - reviewConfidence) * NEUTRAL_BASELINE + reviewConfidence * rawRatingScore
  );

  // 2. Reliability / completion component (30% weight)
  const resolvedOutcomeCount =
    safeCompleted + safeVendorCancelled + safeExpired;
  const completionRate =
    resolvedOutcomeCount === 0
      ? 1
      : round2(safeCompleted / resolvedOutcomeCount);
  const reliabilityConfidence = Math.min(1, resolvedOutcomeCount / 5);
  const rawReliabilityScore =
    resolvedOutcomeCount === 0 ? NEUTRAL_BASELINE : completionRate * 100;
  const reliabilityScore = round2(
    (1 - reliabilityConfidence) * NEUTRAL_BASELINE +
      reliabilityConfidence * rawReliabilityScore
  );

  // 3. Responsiveness component (15% weight)
  const responseRate =
    safeEnquiriesTotal === 0
      ? 1
      : round2(safeEnquiriesResponded / safeEnquiriesTotal);
  const responsivenessConfidence = Math.min(1, safeEnquiriesTotal / 5);
  const rawResponsivenessScore =
    safeEnquiriesTotal === 0 ? NEUTRAL_BASELINE : responseRate * 100;
  const responsivenessScore = round2(
    (1 - responsivenessConfidence) * NEUTRAL_BASELINE +
      responsivenessConfidence * rawResponsivenessScore
  );

  // 4. Experience / volume component (10% weight) — starts at neutral 50, reaches 100 at 10 completed bookings
  const experienceScore = round2(
    safeCompleted === 0 ? NEUTRAL_BASELINE : Math.min(100, 50 + safeCompleted * 5)
  );

  const baseScore = round2(
    ratingScore * 0.45 +
      reliabilityScore * 0.3 +
      responsivenessScore * 0.15 +
      experienceScore * 0.1
  );

  const penaltyDeduction = round2(Math.min(50, safePenalty));
  const reputationScore = round2(clamp(baseScore - penaltyDeduction, 0, 100));

  let tier: ReputationTierValue = 'NEW';
  if (
    reputationScore >= 85 &&
    safeReviews >= 5 &&
    safeCompleted >= 5 &&
    safePenalty === 0
  ) {
    tier = 'TOP_RATED';
  } else if (reputationScore >= 75 && safeCompleted >= 3) {
    tier = 'GOLD';
  } else if (reputationScore >= 60 && safeCompleted >= 1) {
    tier = 'SILVER';
  } else if (safeCompleted >= 1 || safeReviews >= 1) {
    tier = 'BRONZE';
  }

  return {
    ratingScore,
    reliabilityScore,
    responsivenessScore,
    experienceScore,
    baseScore,
    penaltyDeduction,
    completionRate,
    responseRate,
    reputationScore,
    tier,
  };
}
