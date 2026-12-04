import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  getAdminDashboard,
  getConsumerDashboard,
  getVendorDashboard,
} from './dashboards.controller.js';
import { dashboardQuerySchema } from './dashboards.validator.js';

const dashboardsRouter = Router();
const adminDashboardRouter = Router();

/**
 * @openapi
 * /dashboards/consumer:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get authenticated consumer dashboard summary (enquiries, bookings, spend, alerts)
 *     parameters:
 *       - in: query
 *         name: periodDays
 *         schema: { type: integer, minimum: 1, maximum: 365, default: 30 }
 *     responses:
 *       200:
 *         description: Consumer dashboard retrieved
 */
dashboardsRouter.get(
  '/consumer',
  requireAuth,
  validateRequest({ query: dashboardQuerySchema }),
  getConsumerDashboard
);

/**
 * @openapi
 * /dashboards/vendor:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get authenticated vendor dashboard summary (reputation, pipeline, bookings, earnings, alerts)
 *     parameters:
 *       - in: query
 *         name: periodDays
 *         schema: { type: integer, minimum: 1, maximum: 365, default: 30 }
 *     responses:
 *       200:
 *         description: Vendor dashboard retrieved
 */
dashboardsRouter.get(
  '/vendor',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: dashboardQuerySchema }),
  getVendorDashboard
);

/**
 * @openapi
 * /admin/dashboard:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get platform-wide Admin operations, GMV/commission financials, and moderation queue metrics
 *     parameters:
 *       - in: query
 *         name: periodDays
 *         schema: { type: integer, minimum: 1, maximum: 365, default: 30 }
 *     responses:
 *       200:
 *         description: Admin dashboard retrieved
 */
adminDashboardRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: dashboardQuerySchema }),
  getAdminDashboard
);

export { adminDashboardRouter, dashboardsRouter };
