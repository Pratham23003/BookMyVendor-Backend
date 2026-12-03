import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { authService } from './auth.service.js';

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const profile = await authService.getCurrentUserProfile(req.auth);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated user retrieved successfully',
    data: profile,
  });
}

export function verifyAdminAccess(req: Request, res: Response): void {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  sendSuccess(res, {
    statusCode: 200,
    message: 'Admin access verified',
    data: {
      userId: req.auth.user.id,
      roles: req.auth.user.roles,
    },
  });
}
