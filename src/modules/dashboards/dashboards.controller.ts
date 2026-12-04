import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { dashboardsService } from './dashboards.service.js';
import { dashboardQuerySchema } from './dashboards.validator.js';

export async function getConsumerDashboard(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = dashboardQuerySchema.parse(req.query);
  const data = await dashboardsService.getConsumerDashboard(
    req.auth.user.id,
    query
  );
  sendSuccess(res, { message: 'Consumer dashboard retrieved', data });
}

export async function getVendorDashboard(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = dashboardQuerySchema.parse(req.query);
  const data = await dashboardsService.getVendorDashboard(
    req.auth.user.id,
    query
  );
  sendSuccess(res, { message: 'Vendor dashboard retrieved', data });
}

export async function getAdminDashboard(
  req: Request,
  res: Response
): Promise<void> {
  const query = dashboardQuerySchema.parse(req.query);
  const data = await dashboardsService.getAdminDashboard(query);
  sendSuccess(res, { message: 'Admin dashboard retrieved', data });
}
