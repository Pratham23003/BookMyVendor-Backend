import type { IncomingHttpHeaders } from 'node:http';
import { fromNodeHeaders } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
import { auth } from '../config/auth.js';
import { prisma } from '../config/database.js';
import { AccountStatus, type Role } from '../generated/prisma/enums.js';
import { ApiError } from '../utils/ApiError.js';
import type { AuthenticatedContext } from '../types/express.js';

/**
 * Resolves and validates a Better Auth session + ACTIVE user account from HTTP/WebSocket headers.
 */
export async function authenticateNodeHeaders(
  headers: IncomingHttpHeaders
): Promise<AuthenticatedContext> {
  const sessionResult = await auth.api.getSession({
    headers: fromNodeHeaders(headers),
  });

  if (!sessionResult?.session || !sessionResult.user) {
    throw ApiError.unauthorized('Authentication required');
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionResult.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      status: true,
      roles: {
        select: {
          role: true,
        },
      },
    },
  });

  if (!user) {
    throw ApiError.unauthorized('Authentication required');
  }

  if (
    user.status === AccountStatus.SUSPENDED ||
    user.status === AccountStatus.BANNED
  ) {
    throw ApiError.forbidden(
      'Your account is not active. Please contact support.'
    );
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      status: user.status,
      roles: user.roles.map((entry) => entry.role),
    },
    session: {
      id: sessionResult.session.id,
      expiresAt: sessionResult.session.expiresAt,
    },
  };
}

/**
 * Requires a valid Better Auth database-backed session and an ACTIVE account.
 * Attaches authoritative user details, status, and roles to `req.auth`.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  req.auth = await authenticateNodeHeaders(req.headers);
  next();
}

/**
 * Requires the authenticated user to hold at least one of the specified roles.
 * Must be used after `requireAuth`.
 */
export function requireRoles(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw ApiError.unauthorized('Authentication required');
    }

    const hasRequiredRole = req.auth.user.roles.some((role) =>
      allowedRoles.includes(role)
    );

    if (!hasRequiredRole) {
      throw ApiError.forbidden('Insufficient permissions for this resource');
    }

    next();
  };
}
