import { z } from 'zod';

export const serviceIdParamSchema = z.object({
  serviceId: z.string().uuid('Invalid serviceId format'),
});

export const listVendorServicesQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});

export const createServiceSchema = z
  .object({
    categoryId: z.string().uuid('Invalid categoryId format'),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().min(10).max(2000),
    startingPriceMinor: z
      .number()
      .int('startingPriceMinor must be an integer in minor currency units')
      .positive('startingPriceMinor must be greater than 0'),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
      .default('INR'),
    pricingDescription: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

export const updateServiceSchema = z
  .object({
    categoryId: z.string().uuid('Invalid categoryId format').optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    startingPriceMinor: z
      .number()
      .int('startingPriceMinor must be an integer in minor currency units')
      .positive('startingPriceMinor must be greater than 0')
      .optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
      .optional(),
    pricingDescription: z.string().trim().min(1).max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
