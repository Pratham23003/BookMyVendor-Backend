import { z } from 'zod';

export const vendorIdParamSchema = z.object({
  vendorId: z.string().uuid('Invalid vendorId format'),
});

export const reputationHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export type ReputationHistoryQuery = z.infer<
  typeof reputationHistoryQuerySchema
>;
