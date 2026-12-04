export interface RatingSummary {
  averageRating: number;
  reviewCount: number;
  histogram: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}

/**
 * Computes average rating (rounded to 2 decimal places), total count, and
 * 1..5 star distribution from a list of published ratings.
 */
export function computeRatingSummary(ratings: number[]): RatingSummary {
  const histogram = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  let count = 0;

  for (const raw of ratings) {
    const rating = Math.trunc(raw);
    if (rating < 1 || rating > 5) {
      continue;
    }
    histogram[rating as 1 | 2 | 3 | 4 | 5] += 1;
    sum += rating;
    count += 1;
  }

  const averageRating =
    count === 0 ? 0 : Math.round((sum / count) * 100) / 100;

  return {
    averageRating,
    reviewCount: count,
    histogram,
  };
}
