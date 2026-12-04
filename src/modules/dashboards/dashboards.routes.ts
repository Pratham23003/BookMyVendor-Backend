import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import {
  getAdminDashboard,
  getConsumerDashboard,
  getVendorDashboard,
} from './dashboards.controller.js';

const dashboardsRouter = Router();

dashboardsRouter.use(requireAuth);

/**
 * @openapi
 * /dashboards/consumer:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get consumer dashboard aggregation
 *     responses:
 *       200:
 *         description: Consumer dashboard retrieved successfully
 *       401:
 *         description: Authentication required
 */
dashboardsRouter.get(
  '/consumer',
  requireRoles(Role.CONSUMER),
  getConsumerDashboard
);

/**
 * @openapi
 * /dashboards/vendor:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get vendor dashboard aggregation
 *     responses:
 *       200:
 *         description: Vendor dashboard retrieved successfully
 *       403:
 *         description: VENDOR role required
 */
dashboardsRouter.get(
  '/vendor',
  requireRoles(Role.VENDOR),
  getVendorDashboard
);

/**
 * @openapi
 * /dashboards/admin:
 *   get:
 *     tags:
 *       - Dashboards
 *     summary: Get admin platform overview dashboard
 *     responses:
 *       200:
 *         description: Admin dashboard retrieved successfully
 *       403:
 *         description: ADMIN role required
 */
dashboardsRouter.get(
  '/admin',
  requireRoles(Role.ADMIN),
  getAdminDashboard
);

export { dashboardsRouter };
