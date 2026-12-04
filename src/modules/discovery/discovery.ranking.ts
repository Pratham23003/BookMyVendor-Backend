import { DISCOVERY_RANKING_WEIGHTS } from '../../config/discovery.js';

export interface RankableVendorService {
  name: string;
  description: string;
  category: {
    name: string;
  };
}

export interface RankableVendorInput {
  businessName: string;
  description: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
  websiteUrl: string | null;
  socialLinks: unknown;
  phoneVerified: boolean;
  services: RankableVendorService[];
  portfolios: Array<{
    _count: {
      media: number;
    };
  }>;
  activeRankingPenalty: number;
  reputationScore?: number;
}

export interface VendorRankingBreakdown {
  searchRelevance: number;
  profileCompleteness: number;
  portfolioCompleteness: number;
  reputationScore: number;
  activeRankingPenalty: number;
  totalScore: number;
}

function scoreFieldMatch(text: string, query: string): number {
  const normalizedText = text.trim().toLowerCase();
  if (!normalizedText || !query) {
    return 0;
  }
  if (normalizedText === query) {
    return 1;
  }
  if (normalizedText.startsWith(query)) {
    return 0.85;
  }
  if (normalizedText.includes(query)) {
    return 0.65;
  }

  const tokens = query.split(/\s+/).filter((token) => token.length > 1);
  if (tokens.length === 0) {
    return 0;
  }
  const matchedTokens = tokens.filter((token) =>
    normalizedText.includes(token)
  );
  return matchedTokens.length > 0
    ? (matchedTokens.length / tokens.length) * 0.45
    : 0;
}

export function computeSearchRelevanceScore(
  vendor: Pick<RankableVendorInput, 'businessName' | 'description' | 'services'>,
  rawQuery?: string
): number {
  const query = rawQuery?.trim().toLowerCase() ?? '';
  if (!query) {
    // Neutral baseline when no search keyword is provided.
    return 50;
  }

  const businessNameScore = scoreFieldMatch(vendor.businessName, query) * 45;
  const businessDescScore = scoreFieldMatch(vendor.description, query) * 15;

  let bestServiceName = 0;
  let bestServiceDesc = 0;
  let bestCategoryName = 0;

  for (const service of vendor.services) {
    bestServiceName = Math.max(
      bestServiceName,
      scoreFieldMatch(service.name, query)
    );
    bestServiceDesc = Math.max(
      bestServiceDesc,
      scoreFieldMatch(service.description, query)
    );
    bestCategoryName = Math.max(
      bestCategoryName,
      scoreFieldMatch(service.category.name, query)
    );
  }

  const combined =
    businessNameScore +
    businessDescScore +
    bestCategoryName * 20 +
    bestServiceName * 15 +
    bestServiceDesc * 5;

  return Math.min(100, Math.round(combined * 100) / 100);
}

export function computeProfileCompletenessScore(
  vendor: Pick<
    RankableVendorInput,
    | 'logoUrl'
    | 'coverImageUrl'
    | 'websiteUrl'
    | 'socialLinks'
    | 'description'
    | 'phoneVerified'
    | 'services'
  >
): number {
  let score = 0;
  if (vendor.logoUrl) score += 20;
  if (vendor.coverImageUrl) score += 20;
  if (vendor.description.trim().length >= 80) score += 15;
  if (vendor.phoneVerified) score += 15;
  if (vendor.websiteUrl) score += 10;
  if (
    vendor.socialLinks &&
    typeof vendor.socialLinks === 'object' &&
    Object.keys(vendor.socialLinks as Record<string, unknown>).length > 0
  ) {
    score += 10;
  }
  if (vendor.services.length >= 2) score += 10;
  return Math.min(100, score);
}

export function computePortfolioCompletenessScore(
  portfolios: RankableVendorInput['portfolios']
): number {
  const portfolioCount = portfolios.length;
  const mediaCount = portfolios.reduce((sum, p) => sum + p._count.media, 0);

  const portfolioScore = Math.min(3, portfolioCount) / 3;
  const mediaScore = Math.min(6, mediaCount) / 6;

  return Math.round((portfolioScore * 0.5 + mediaScore * 0.5) * 10000) / 100;
}

export function computeVendorRanking(
  vendor: RankableVendorInput,
  rawQuery?: string
): VendorRankingBreakdown {
  const searchRelevance = computeSearchRelevanceScore(vendor, rawQuery);
  const profileCompleteness = computeProfileCompletenessScore(vendor);
  const portfolioCompleteness = computePortfolioCompletenessScore(
    vendor.portfolios
  );
  const reputationScore =
    vendor.reputationScore !== undefined ? vendor.reputationScore : 50;

  const weightedScore =
    searchRelevance * DISCOVERY_RANKING_WEIGHTS.searchRelevance +
    profileCompleteness * DISCOVERY_RANKING_WEIGHTS.profileCompleteness +
    portfolioCompleteness * DISCOVERY_RANKING_WEIGHTS.portfolioCompleteness +
    reputationScore * DISCOVERY_RANKING_WEIGHTS.reputationScore;

  const totalScore =
    Math.round((weightedScore - vendor.activeRankingPenalty) * 100) / 100;

  return {
    searchRelevance,
    profileCompleteness,
    portfolioCompleteness,
    reputationScore,
    activeRankingPenalty: vendor.activeRankingPenalty,
    totalScore,
  };
}
