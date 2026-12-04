import { z } from 'zod';
import {
  SettlementStatus,
  VendorEarningStatus,
} from '../../generated/prisma/enums.js';

export const settlementIdParamSchema = z.object({
  settlementId: z.string().uuid('Invalid settlementId format'),
});

export const updatePlatformSettingsBodySchema = z.object({
  commissionRateBps: z
    .number()
    .int()
    .min(0, 'Commission rate cannot be negative')
    .max(5000, 'Commission rate cannot exceed 5000 bps (50%)'),
});

export const listEarningsQuerySchema = z.object({
  vendorId: z.string().uuid().optional(),
  status: z.nativeEnum(VendorEarningStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const listSettlementsQuerySchema = z.object({
  vendorId: z.string().uuid().optional(),
  status: z.nativeEnum(SettlementStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createSettlementBodySchema = z.object({
  vendorId: z.string().uuid('Invalid vendorId format'),
  earningIds: z.array(z.string().uuid()).min(1).max(100).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
  payoutMethodSnapshot: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const failSettlementBodySchema = z
  .object({
    reason: z.string().trim().min(2).max(500).optional(),
  })
  .optional()
  .default({});

export type UpdatePlatformSettingsInput = z.infer<
  typeof updatePlatformSettingsBodySchema
>;
export type ListEarningsQuery = z.infer<typeof listEarningsQuerySchema>;
export type ListSettlementsQuery = z.infer<typeof listSettlementsQuerySchema>;
export type CreateSettlementInput = z.infer<typeof createSettlementBodySchema>;
export type FailSettlementInput = z.infer<typeof failSettlementBodySchema>;
