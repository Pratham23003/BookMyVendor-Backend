import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(5000),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (val) =>
        val.startsWith('postgresql://') || val.startsWith('postgres://'),
      'DATABASE_URL must be a valid PostgreSQL connection string (postgresql:// or postgres://)'
    ),
  DIRECT_URL: z
    .string()
    .optional()
    .refine(
      (val) =>
        !val || val.startsWith('postgresql://') || val.startsWith('postgres://'),
      'DIRECT_URL must be a valid PostgreSQL connection string (postgresql:// or postgres://)'
    ),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z
    .string()
    .url('BETTER_AUTH_URL must be a valid URL')
    .default('http://localhost:5000'),
  TRUSTED_ORIGINS: z.string().optional(),
  MAIL_PROVIDER: z.enum(['dev-file', 'smtp', 'resend', 'brevo']).default('dev-file'),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  BREVO_API_KEY: z.string().trim().min(1).optional(),
  SMTP_HOST: z.string().trim().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  SMTP_USER: z.string().trim().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
  MAIL_FROM: z.string().trim().min(1).optional(),
  CLOUDINARY_CLOUD_NAME: z.string().trim().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().trim().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().trim().min(1).optional(),
  VERIFICATION_ENCRYPTION_KEY: z
    .string()
    .trim()
    .regex(
      /^[0-9a-fA-F]{64}$/,
      'VERIFICATION_ENCRYPTION_KEY must be a 64-character hex string (256-bit key)'
    )
    .optional(),
  VERIFICATION_ENCRYPTION_KEY_VERSION: z.coerce
    .number()
    .int()
    .min(1)
    .default(1),
  VERIFICATION_PREVIOUS_ENCRYPTION_KEYS: z.string().trim().optional(),
  VERIFICATION_MAX_DOCUMENT_SIZE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(2097152),
  VERIFICATION_MAX_DOCUMENTS_PER_APPLICATION: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(10),
  VERIFICATION_MAX_STORAGE_PER_VENDOR_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(20971520),
  VERIFICATION_GLOBAL_STORAGE_LIMIT_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(314572800),
  VERIFICATION_DOCUMENT_RETENTION_DAYS: z.coerce
    .number()
    .int()
    .min(1)
    .default(30),
  VERIFICATION_LIVE_COLLECTION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  SMS_PROVIDER: z.enum(['dev-file', 'email-fallback', 'disabled']).default('dev-file'),
  MALWARE_SCANNER_MODE: z
    .enum(['synthetic-dev', 'disabled'])
    .default('synthetic-dev'),
  PAYMENT_PROVIDER: z
    .enum(['dev-test', 'razorpay', 'disabled'])
    .default('dev-test'),
  PAYMENT_WEBHOOK_SECRET: z.string().trim().min(16).optional(),
  RAZORPAY_KEY_ID: z.string().trim().min(1).optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(16).optional(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  ENABLE_API_DOCS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  LOG_LEVEL: z
    .enum(['error', 'warn', 'info', 'http', 'debug'])
    .default('debug'),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    if (
      data.MAIL_PROVIDER !== 'smtp' &&
      data.MAIL_PROVIDER !== 'resend' &&
      data.MAIL_PROVIDER !== 'brevo'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_PROVIDER'],
        message:
          'MAIL_PROVIDER must be set to "smtp", "resend", or "brevo" in production',
      });
    }
    if (!data.CLOUDINARY_CLOUD_NAME) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_CLOUD_NAME'],
        message: 'CLOUDINARY_CLOUD_NAME is required in production',
      });
    }
    if (!data.CLOUDINARY_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_API_KEY'],
        message: 'CLOUDINARY_API_KEY is required in production',
      });
    }
    if (!data.CLOUDINARY_API_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_API_SECRET'],
        message: 'CLOUDINARY_API_SECRET is required in production',
      });
    }
    if (
      data.PAYMENT_PROVIDER !== 'disabled' &&
      !data.PAYMENT_WEBHOOK_SECRET
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['PAYMENT_WEBHOOK_SECRET'],
        message:
          'PAYMENT_WEBHOOK_SECRET is required in production when payments are enabled',
      });
    }
  }

  if (data.MAIL_PROVIDER === 'brevo' && !data.BREVO_API_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['BREVO_API_KEY'],
      message: 'BREVO_API_KEY is required when MAIL_PROVIDER=brevo',
    });
  }

  if (data.MAIL_PROVIDER === 'resend' && !data.RESEND_API_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['RESEND_API_KEY'],
      message: 'RESEND_API_KEY is required when MAIL_PROVIDER=resend',
    });
  }

  if (data.MAIL_PROVIDER === 'smtp') {
    if (!data.SMTP_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST is required when MAIL_PROVIDER=smtp',
      });
    }
    if (!data.SMTP_USER) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_USER'],
        message: 'SMTP_USER is required when MAIL_PROVIDER=smtp',
      });
    }
    if (!data.SMTP_PASS) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_PASS'],
        message: 'SMTP_PASS is required when MAIL_PROVIDER=smtp',
      });
    }
  }

  if (data.PAYMENT_PROVIDER === 'razorpay') {
    if (!data.RAZORPAY_KEY_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['RAZORPAY_KEY_ID'],
        message: 'RAZORPAY_KEY_ID is required when PAYMENT_PROVIDER=razorpay',
      });
    }
    if (!data.RAZORPAY_KEY_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['RAZORPAY_KEY_SECRET'],
        message: 'RAZORPAY_KEY_SECRET is required when PAYMENT_PROVIDER=razorpay',
      });
    }
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formattedErrors = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');

  console.error(
    `[env] Invalid environment configuration:\n${formattedErrors}\nCheck your .env file against .env.example.`
  );
  process.exit(1);
}

export const env = parsed.data;

export const corsOrigins: string[] = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const trustedOrigins: string[] = env.TRUSTED_ORIGINS
  ? env.TRUSTED_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  : Array.from(new Set([...corsOrigins, env.BETTER_AUTH_URL]));
