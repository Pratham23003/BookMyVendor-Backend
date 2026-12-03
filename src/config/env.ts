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
  LOG_LEVEL: z
    .enum(['error', 'warn', 'info', 'http', 'debug'])
    .default('debug'),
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
