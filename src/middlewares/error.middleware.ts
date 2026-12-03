import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError, type ErrorDetail } from '../utils/ApiError.js';
import type { ErrorEnvelope } from '../utils/ApiResponse.js';

function formatZodError(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response<ErrorEnvelope> {
  let statusCode = 500;
  let message = 'Internal server error';
  let errors: ErrorDetail[] = [];

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    errors = formatZodError(err);
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload';
  } else if (err instanceof Error && env.NODE_ENV === 'development') {
    message = err.message;
  }

  const logPayload = {
    method: req.method,
    path: req.originalUrl,
    statusCode,
    message: err instanceof Error ? err.message : String(err),
    ...(env.NODE_ENV === 'development' && err instanceof Error
      ? { stack: err.stack }
      : {}),
  };

  if (statusCode >= 500) {
    logger.error('Unhandled server error', logPayload);
  } else {
    logger.warn('Request error', logPayload);
  }

  const responseBody: ErrorEnvelope = {
    success: false,
    message,
    errors,
  };

  return res.status(statusCode).json(responseBody);
}
