import { z } from 'zod';
import { EnquiryStatus } from '../../generated/prisma/enums.js';

export const createEnquirySchema = z
  .object({
    vendorId: z.string().uuid('Invalid vendorId format'),
    serviceId: z.string().uuid('Invalid serviceId format').optional(),
    eventType: z.string().trim().min(2).max(100),
    eventStartAt: z.coerce.date(),
    eventEndAt: z.coerce.date().optional(),
    eventLocation: z.string().trim().min(2).max(250),
    eventCity: z.string().trim().min(2).max(100),
    eventState: z.string().trim().min(2).max(100),
    requirements: z.string().trim().min(10).max(3000),
    budgetMinor: z.number().int().positive().optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code')
      .default('INR'),
  })
  .superRefine((data, ctx) => {
    if (data.eventStartAt.getTime() <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['eventStartAt'],
        message: 'eventStartAt must be in the future',
      });
    }
    if (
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

export const enquiryIdParamSchema = z.object({
  enquiryId: z.string().uuid('Invalid enquiryId format'),
});

export const listEnquiriesQuerySchema = z.object({
  status: z.nativeEnum(EnquiryStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const enquiryReasonBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .optional()
  .default({});

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;
export type EnquiryReasonBody = z.infer<typeof enquiryReasonBodySchema>;
