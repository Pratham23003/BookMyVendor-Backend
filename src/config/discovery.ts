export const DISCOVERY_RANKING_WEIGHTS = {
  searchRelevance: 0.6,
  profileCompleteness: 0.25,
  portfolioCompleteness: 0.15,
} as const;

export const DISCOVERY_PAGINATION = {
  defaultPage: 1,
  defaultLimit: 12,
  maxLimit: 50,
  defaultSuggestionLimit: 8,
  maxSuggestionLimit: 20,
} as const;
