import { z } from 'zod';
import { ReviewStatus } from '../../generated/prisma/enums.js';

export const reviewIdParamSchema = z.object({
  reviewId: z.string().uuid('Invalid reviewId format'),
});

export const createReviewBodySchema = z.object({
  rating: z
    .number()
    .int('Rating must be a whole integer between 1 and 5')
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating cannot exceed 5'),
  title: z.string().trim().min(2).max(120).optional(),
  comment: z
    .string()
    .trim()
    .min(5, 'Review comment must be at least 5 characters')
    .max(2000, 'Review comment cannot exceed 2000 characters'),
});

export const updateReviewBodySchema = z
  .object({
    rating: z
      .number()
      .int('Rating must be a whole integer between 1 and 5')
      .min(1, 'Rating must be at least 1')
      .max(5, 'Rating cannot exceed 5')
      .optional(),
    title: z.string().trim().min(2).max(120).nullable().optional(),
    comment: z
      .string()
      .trim()
      .min(5, 'Review comment must be at least 5 characters')
      .max(2000, 'Review comment cannot exceed 2000 characters')
      .optional(),
  })
  .refine(
    (data) =>
      data.rating !== undefined ||
      data.title !== undefined ||
      data.comment !== undefined,
    {
      message: 'At least one field (rating, title, or comment) must be provided',
    }
  );

export const vendorReplyBodySchema = z.object({
  reply: z
    .string()
    .trim()
    .min(2, 'Reply must be at least 2 characters')
    .max(1500, 'Reply cannot exceed 1500 characters'),
});

export const moderateReviewBodySchema = z.object({
  status: z.enum([
    ReviewStatus.PUBLISHED,
    ReviewStatus.HIDDEN,
    ReviewStatus.REMOVED,
  ]),
  reason: z
    .string()
    .trim()
    .min(3, 'Moderation reason must be at least 3 characters')
    .max(500),
});

export const listPublicVendorReviewsQuerySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  sort: z
    .enum(['newest', 'highest', 'lowest'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const listMyReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const listAdminReviewsQuerySchema = z.object({
  vendorId: z.string().uuid().optional(),
  status: z.nativeEnum(ReviewStatus).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateReviewInput = z.infer<typeof createReviewBodySchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewBodySchema>;
export type VendorReplyInput = z.infer<typeof vendorReplyBodySchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewBodySchema>;
export type ListPublicVendorReviewsQuery = z.infer<
  typeof listPublicVendorReviewsQuerySchema
>;
export type ListMyReviewsQuery = z.infer<typeof listMyReviewsQuerySchema>;
export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuerySchema>;
