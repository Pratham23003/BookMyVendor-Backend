import { z } from 'zod';
import { DISCOVERY_PAGINATION } from '../../config/discovery.js';

function parseStringList(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const rawItems = Array.isArray(value) ? value : [value];
  const parsed = rawItems
    .flatMap((item) => String(item).split(','))
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return parsed.length > 0 ? Array.from(new Set(parsed)) : undefined;
}

export const vendorSortOptions = [
  'recommended',
  'top_rated',
  'most_reviewed',
  'price_asc',
  'price_desc',
  'name_asc',
  'name_desc',
  'newest',
] as const;

export type VendorSortOption = (typeof vendorSortOptions)[number];

export const discoverVendorsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    search: z.string().trim().max(120).optional(),
    category: z.preprocess(parseStringList, z.array(z.string().min(1)).optional()),
    categories: z.preprocess(
      parseStringList,
      z.array(z.string().min(1)).optional()
    ),
    city: z.string().trim().min(1).max(100).optional(),
    state: z.string().trim().min(1).max(100).optional(),
    minPrice: z.coerce.number().int().nonnegative().optional(),
    maxPrice: z.coerce.number().int().nonnegative().optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
    sort: z.enum(vendorSortOptions).default('recommended'),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .default(DISCOVERY_PAGINATION.defaultPage),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(DISCOVERY_PAGINATION.maxLimit)
      .default(DISCOVERY_PAGINATION.defaultLimit),
  })
  .superRefine((data, ctx) => {
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.maxPrice < data.minPrice
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxPrice'],
        message: 'maxPrice must be greater than or equal to minPrice',
      });
    }
  });

export const suggestionsQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DISCOVERY_PAGINATION.maxSuggestionLimit)
    .default(DISCOVERY_PAGINATION.defaultSuggestionLimit),
});

export const vendorSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(150),
});

export const vendorPortfolioParamsSchema = z.object({
  slug: z.string().trim().min(1).max(150),
  portfolioId: z.string().uuid('Invalid portfolioId format'),
});

export type DiscoverVendorsQuery = z.infer<typeof discoverVendorsQuerySchema>;
export type SuggestionsQuery = z.infer<typeof suggestionsQuerySchema>;
