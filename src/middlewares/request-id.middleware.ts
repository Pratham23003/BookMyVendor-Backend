import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,64}$/;

export function resolveRequestId(incomingHeader: string | undefined): string {
  if (incomingHeader && SAFE_REQUEST_ID_PATTERN.test(incomingHeader)) {
    return incomingHeader;
  }
  return crypto.randomUUID();
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const headerVal = req.header('x-request-id') ?? undefined;
  const requestId = resolveRequestId(headerVal);
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
