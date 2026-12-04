import { z } from 'zod';
import { DISCOVERY_PAGINATION } from '../../config/discovery.js';

export const savedVendorParamSchema = z.object({
  vendorId: z.string().uuid('Invalid vendorId format'),
});

export const listSavedVendorsQuerySchema = z.object({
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
});

export type ListSavedVendorsQuery = z.infer<typeof listSavedVendorsQuerySchema>;
