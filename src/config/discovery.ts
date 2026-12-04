export const DISCOVERY_RANKING_WEIGHTS = {
  searchRelevance: 0.45,
  profileCompleteness: 0.2,
  portfolioCompleteness: 0.1,
  reputationScore: 0.25,
} as const;

export const DISCOVERY_PAGINATION = {
  defaultPage: 1,
  defaultLimit: 12,
  maxLimit: 50,
  defaultSuggestionLimit: 8,
  maxSuggestionLimit: 20,
} as const;
