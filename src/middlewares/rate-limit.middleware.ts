import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export function createSecurityRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      success: false,
      message: options.message,
      errors: [],
    },
  });
}

export const apiRateLimiter = createSecurityRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 300 : 5000,
  message: 'Too many API requests from this client; please retry shortly',
});

export const authRateLimiter = createSecurityRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 40 : 1000,
  message: 'Too many authentication attempts; please retry later',
});
