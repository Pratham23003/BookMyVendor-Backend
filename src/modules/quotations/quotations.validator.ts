import { z } from 'zod';
import {
  CancellationPolicyType,
  QuotationStatus,
} from '../../generated/prisma/enums.js';

export const DEFAULT_QUOTATION_VALIDITY_HOURS = 48;

export const quotationItemSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  quantity: z.number().int().positive().max(1000),
  unitPriceMinor: z.number().int().positive().max(100_000_000_00),
});

export const createQuotationSchema = z
  .object({
    serviceId: z.string().uuid('Invalid serviceId format').optional(),
    title: z.string().trim().min(3).max(180),
    serviceRequirements: z.string().trim().min(10).max(4000),
    eventStartAt: z.coerce.date().optional(),
    eventEndAt: z.coerce.date().optional(),
    eventLocation: z.string().trim().min(2).max(250).optional(),
    eventCity: z.string().trim().min(2).max(100).optional(),
    eventState: z.string().trim().min(2).max(100).optional(),
    items: z.array(quotationItemSchema).min(1).max(50),
    discountMinor: z.number().int().nonnegative().default(0),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
      .default('INR'),
    requiredAdvanceMinor: z.number().int().positive(),
    cancellationPolicy: z.nativeEnum(CancellationPolicyType),
    termsAndConditions: z.string().trim().max(4000).optional(),
    validityHours: z
      .number()
      .int()
      .min(1)
      .max(720)
      .default(DEFAULT_QUOTATION_VALIDITY_HOURS),
  })
  .superRefine((data, ctx) => {
    if (
      data.eventStartAt &&
      data.eventEndAt &&
      data.eventEndAt.getTime() < data.eventStartAt.getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['eventEndAt'],
        message: 'eventEndAt must be on or after eventStartAt',
      });
    }
  });

export const updateQuotationSchema = z
  .object({
    serviceId: z.string().uuid('Invalid serviceId format').nullable().optional(),
    title: z.string().trim().min(3).max(180).optional(),
    serviceRequirements: z.string().trim().min(10).max(4000).optional(),
    eventStartAt: z.coerce.date().optional(),
    eventEndAt: z.coerce.date().nullable().optional(),
    eventLocation: z.string().trim().min(2).max(250).optional(),
    eventCity: z.string().trim().min(2).max(100).optional(),
    eventState: z.string().trim().min(2).max(100).optional(),
    items: z.array(quotationItemSchema).min(1).max(50).optional(),
    discountMinor: z.number().int().nonnegative().optional(),
    requiredAdvanceMinor: z.number().int().positive().optional(),
    cancellationPolicy: z.nativeEnum(CancellationPolicyType).optional(),
    termsAndConditions: z.string().trim().max(4000).nullable().optional(),
    validityHours: z.number().int().min(1).max(720).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const reviseQuotationSchema = z.object({
  serviceId: z.string().uuid('Invalid serviceId format').nullable().optional(),
  title: z.string().trim().min(3).max(180).optional(),
  serviceRequirements: z.string().trim().min(10).max(4000).optional(),
  eventStartAt: z.coerce.date().optional(),
  eventEndAt: z.coerce.date().nullable().optional(),
  eventLocation: z.string().trim().min(2).max(250).optional(),
  eventCity: z.string().trim().min(2).max(100).optional(),
  eventState: z.string().trim().min(2).max(100).optional(),
  items: z.array(quotationItemSchema).min(1).max(50).optional(),
  discountMinor: z.number().int().nonnegative().optional(),
  requiredAdvanceMinor: z.number().int().positive().optional(),
  cancellationPolicy: z.nativeEnum(CancellationPolicyType).optional(),
  termsAndConditions: z.string().trim().max(4000).nullable().optional(),
  validityHours: z.number().int().min(1).max(720).optional(),
  sendImmediately: z.boolean().default(false),
});

export const quotationIdParamSchema = z.object({
  quotationId: z.string().uuid('Invalid quotationId format'),
});

export const listQuotationsQuerySchema = z.object({
  role: z.enum(['all', 'consumer', 'vendor']).default('all'),
  status: z.nativeEnum(QuotationStatus).optional(),
  enquiryId: z.string().uuid('Invalid enquiryId format').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const quotationReasonBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .optional()
  .default({});

export type CreateQuotationInput = z.infer<typeof createQuotationSchema>;
export type UpdateQuotationInput = z.infer<typeof updateQuotationSchema>;
export type ReviseQuotationInput = z.infer<typeof reviseQuotationSchema>;
export type ListQuotationsQuery = z.infer<typeof listQuotationsQuerySchema>;
export type QuotationReasonBody = z.infer<typeof quotationReasonBodySchema>;
