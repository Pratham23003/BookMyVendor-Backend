import { z } from 'zod';

export const portfolioIdParamSchema = z.object({
  portfolioId: z.string().uuid('Invalid portfolioId format'),
});

export const portfolioMediaParamsSchema = z.object({
  portfolioId: z.string().uuid('Invalid portfolioId format'),
  mediaId: z.string().uuid('Invalid mediaId format'),
});

export const createPortfolioSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().min(10).max(2000),
    eventType: z.string().trim().min(2).max(80).optional(),
    eventDate: z.coerce.date().optional(),
    location: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

export const updatePortfolioSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    eventType: z.string().trim().min(2).max(80).nullable().optional(),
    eventDate: z.coerce.date().nullable().optional(),
    location: z.string().trim().min(2).max(120).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const uploadPortfolioMediaBodySchema = z
  .object({
    altText: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export type CreatePortfolioInput = z.infer<typeof createPortfolioSchema>;
export type UpdatePortfolioInput = z.infer<typeof updatePortfolioSchema>;
