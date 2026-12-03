import { z } from 'zod';
import {
  VerificationApplicationStatus,
  VerificationDocumentType,
  VendorBusinessType,
} from '../../generated/prisma/enums.js';

export const verificationIdParamSchema = z.object({
  verificationId: z.string().uuid('Invalid verificationId format'),
});

export const documentIdParamSchema = z.object({
  documentId: z.string().uuid('Invalid documentId format'),
});

export const verificationDocumentParamsSchema = z.object({
  verificationId: z.string().uuid('Invalid verificationId format'),
  documentId: z.string().uuid('Invalid documentId format'),
});

export const createVerificationSchema = z
  .object({
    businessType: z.nativeEnum(VendorBusinessType),
    consentAccepted: z.literal(true, {
      error: 'Privacy and verification consent must be accepted',
    }),
  })
  .strict();

export const uploadVerificationDocBodySchema = z
  .object({
    documentType: z.nativeEnum(VerificationDocumentType),
  })
  .strict();

export const verifyPhoneOtpSchema = z
  .object({
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'OTP must be a 6-digit numeric code'),
  })
  .strict();

export const listAdminVerificationsQuerySchema = z.object({
  status: z.nativeEnum(VerificationApplicationStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminReviewNotesSchema = z
  .object({
    internalReviewNotes: z.string().trim().min(1).max(2000).optional(),
  })
  .strict();

export const adminRejectSchema = z
  .object({
    reason: z.string().trim().min(5).max(1000),
    internalReviewNotes: z.string().trim().min(1).max(2000).optional(),
  })
  .strict();

export const adminReasonSchema = z
  .object({
    reason: z.string().trim().min(5).max(1000),
  })
  .strict();
