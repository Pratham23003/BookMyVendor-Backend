import { env } from './env.js';

export const VERIFICATION_LIMITS = {
  MAX_DOCUMENT_SIZE_BYTES: env.VERIFICATION_MAX_DOCUMENT_SIZE_BYTES,
  MAX_DOCUMENTS_PER_APPLICATION: env.VERIFICATION_MAX_DOCUMENTS_PER_APPLICATION,
  MAX_STORAGE_PER_VENDOR_BYTES: env.VERIFICATION_MAX_STORAGE_PER_VENDOR_BYTES,
  GLOBAL_STORAGE_LIMIT_BYTES: env.VERIFICATION_GLOBAL_STORAGE_LIMIT_BYTES,
  DOCUMENT_RETENTION_DAYS: env.VERIFICATION_DOCUMENT_RETENTION_DAYS,
  SUPPORTED_FORMATS: ['jpeg', 'png', 'pdf'] as const,
  SUPPORTED_MIME_TYPES: ['image/jpeg', 'image/png', 'application/pdf'] as const,
  UPLOAD_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  UPLOAD_RATE_LIMIT_MAX_REQUESTS: 20,
  ADMIN_SENSITIVE_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  ADMIN_SENSITIVE_RATE_LIMIT_MAX_REQUESTS: 60,
  ADMIN_RECENT_AUTH_MAX_AGE_SECONDS: 60 * 60 * 2, // 2 hours
} as const;

export const PHONE_OTP_CONFIG = {
  OTP_LENGTH: 6,
  OTP_EXPIRY_MINUTES: 10,
  MAX_ATTEMPTS: 5,
  RESEND_COOLDOWN_SECONDS: 60,
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000,
  RATE_LIMIT_MAX_REQUESTS: 5,
} as const;

export type VerificationBusinessTypeKey =
  | 'INDIVIDUAL'
  | 'PROPRIETORSHIP'
  | 'PARTNERSHIP'
  | 'COMPANY'
  | 'OTHER';

export type VerificationDocumentTypeKey =
  | 'GOVERNMENT_ID'
  | 'PAN_CARD'
  | 'ADDRESS_PROOF'
  | 'BUSINESS_REGISTRATION'
  | 'GST_CERTIFICATE'
  | 'SUPPORTING_DOCUMENT';

/**
 * Centralized document requirements by vendor business type.
 * Individual freelancers are not required to provide company/GST registration.
 */
export const BUSINESS_TYPE_DOCUMENT_RULES: Record<
  VerificationBusinessTypeKey,
  {
    mandatory: readonly VerificationDocumentTypeKey[];
    optional: readonly VerificationDocumentTypeKey[];
  }
> = {
  INDIVIDUAL: {
    mandatory: ['GOVERNMENT_ID', 'PAN_CARD', 'ADDRESS_PROOF'],
    optional: ['SUPPORTING_DOCUMENT'],
  },
  PROPRIETORSHIP: {
    mandatory: ['GOVERNMENT_ID', 'PAN_CARD', 'ADDRESS_PROOF'],
    optional: ['BUSINESS_REGISTRATION', 'GST_CERTIFICATE', 'SUPPORTING_DOCUMENT'],
  },
  PARTNERSHIP: {
    mandatory: [
      'GOVERNMENT_ID',
      'PAN_CARD',
      'ADDRESS_PROOF',
      'BUSINESS_REGISTRATION',
    ],
    optional: ['GST_CERTIFICATE', 'SUPPORTING_DOCUMENT'],
  },
  COMPANY: {
    mandatory: [
      'GOVERNMENT_ID',
      'PAN_CARD',
      'ADDRESS_PROOF',
      'BUSINESS_REGISTRATION',
    ],
    optional: ['GST_CERTIFICATE', 'SUPPORTING_DOCUMENT'],
  },
  OTHER: {
    mandatory: ['GOVERNMENT_ID', 'PAN_CARD', 'ADDRESS_PROOF'],
    optional: ['BUSINESS_REGISTRATION', 'GST_CERTIFICATE', 'SUPPORTING_DOCUMENT'],
  },
};
