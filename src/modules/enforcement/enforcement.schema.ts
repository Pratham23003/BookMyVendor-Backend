import { z } from 'zod';
import { VendorPenaltyType } from '../../generated/prisma/enums.js';

export const vendorIdParamSchema = z.object({
  vendorId: z.string().uuid('Invalid vendorId format'),
});

export const penaltyParamsSchema = z.object({
  vendorId: z.string().uuid('Invalid vendorId format'),
  penaltyId: z.string().uuid('Invalid penaltyId format'),
});

export const reasonBodySchema = z
  .object({
    reason: z.string().trim().min(5).max(1000),
  })
  .strict();

export const suspendVendorBodySchema = z
  .object({
    reason: z.string().trim().min(5).max(1000),
    expiresAt: z.coerce
      .date()
      .refine((date) => date.getTime() > Date.now(), {
        message: 'expiresAt must be in the future',
      })
      .optional(),
  })
  .strict();

export const issuePenaltyBodySchema = z
  .object({
    penaltyType: z.enum([
      VendorPenaltyType.WARNING,
      VendorPenaltyType.RANKING_PENALTY,
      VendorPenaltyType.BOOKING_RESTRICTION,
      VendorPenaltyType.UNPUBLICATION,
      VendorPenaltyType.SUSPENSION,
    ]),
    reason: z.string().trim().min(5).max(1000),
    rankingPenalty: z.number().int().min(0).max(100).default(0),
    expiresAt: z.coerce
      .date()
      .refine((date) => date.getTime() > Date.now(), {
        message: 'expiresAt must be in the future',
      })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.penaltyType !== VendorPenaltyType.RANKING_PENALTY ||
      data.rankingPenalty > 0,
    {
      message: 'rankingPenalty must be greater than 0 for RANKING_PENALTY',
      path: ['rankingPenalty'],
    }
  );

export type ReasonBodyInput = z.infer<typeof reasonBodySchema>;
export type SuspendVendorBodyInput = z.infer<typeof suspendVendorBodySchema>;
export type IssuePenaltyBodyInput = z.infer<typeof issuePenaltyBodySchema>;
