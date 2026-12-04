import { z } from 'zod';

export const refundIdParamSchema = z.object({
  refundId: z.string().uuid('Invalid refundId format'),
});

export const initiateRefundBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .optional()
  .default({});

export const adminCancelBookingBodySchema = z.object({
  reason: z.string().trim().min(5).max(500),
  refundPercentage: z.number().int().min(0).max(100).default(100),
});

export type InitiateRefundInput = z.infer<typeof initiateRefundBodySchema>;
export type AdminCancelBookingInput = z.infer<
  typeof adminCancelBookingBodySchema
>;
