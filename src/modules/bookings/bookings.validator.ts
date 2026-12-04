import { z } from 'zod';
import { BookingStatus } from '../../generated/prisma/enums.js';

export const bookingIdParamSchema = z.object({
  bookingId: z.string().uuid('Invalid bookingId format'),
});

export const listBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const bookingReasonBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .optional()
  .default({});

export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type BookingReasonBody = z.infer<typeof bookingReasonBodySchema>;
