import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { Prisma } from '../generated/prisma/client.js';
import { ApiError, type ErrorDetail } from '../utils/ApiError.js';
import type { ErrorEnvelope } from '../utils/ApiResponse.js';

function formatZodError(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export function mapErrorToHttp(
  err: unknown,
  nodeEnv: string = env.NODE_ENV
): { statusCode: number; message: string; errors: ErrorDetail[] } {
  if (err instanceof ApiError) {
    return {
      statusCode: err.statusCode,
      message: err.message,
      errors: err.errors,
    };
  }
  if (err instanceof ZodError) {
    return {
      statusCode: 400,
      message: 'Validation failed',
      errors: formatZodError(err),
    };
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return {
      statusCode: 400,
      message: 'Invalid JSON payload',
      errors: [],
    };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return {
        statusCode: 409,
        message: 'A record with this unique value already exists',
        errors: [],
      };
    }
    if (err.code === 'P2025') {
      return {
        statusCode: 404,
        message: 'Requested record was not found',
        errors: [],
      };
    }
  }
  return {
    statusCode: 500,
    message:
      nodeEnv === 'development' && err instanceof Error
        ? err.message
        : 'Internal server error',
    errors: [],
  };
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response<ErrorEnvelope> {
  const { statusCode, message, errors } = mapErrorToHttp(err);

  const logPayload = {
    requestId: req.requestId,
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
