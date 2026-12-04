import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { dashboardsService } from './dashboards.service.js';

export async function getConsumerDashboard(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const dashboard = await dashboardsService.getConsumerDashboard(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Consumer dashboard retrieved successfully',
    data: dashboard,
  });
}

export async function getVendorDashboard(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const dashboard = await dashboardsService.getVendorDashboard(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor dashboard retrieved successfully',
    data: dashboard,
  });
}

export async function getAdminDashboard(
  _req: Request,
  res: Response
): Promise<void> {
  const dashboard = await dashboardsService.getAdminDashboard();
  sendSuccess(res, {
    statusCode: 200,
    message: 'Admin dashboard retrieved successfully',
    data: dashboard,
  });
}
