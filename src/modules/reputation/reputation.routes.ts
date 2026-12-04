import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { vendorSlugParamSchema } from '../discovery/discovery.validator.js';
import {
  adminRecomputeAllReputations,
  adminRecomputeVendorReputation,
  getMyVendorReputation,
  getPublicVendorReputation,
} from './reputation.controller.js';
import {
  reputationHistoryQuerySchema,
  vendorIdParamSchema,
} from './reputation.validator.js';

const vendorReputationRouter = Router();
const publicVendorReputationRouter = Router();
const adminReputationRouter = Router();

/**
 * @openapi
 * /vendors/me/reputation:
 *   get:
 *     tags:
 *       - Reputation
 *     summary: Get authenticated vendor's reputation score, tier, breakdown, and snapshot history
 *     responses:
 *       200:
 *         description: Vendor reputation retrieved
 */
vendorReputationRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: reputationHistoryQuerySchema }),
  getMyVendorReputation
);

/**
 * @openapi
 * /vendors/{slug}/reputation:
 *   get:
 *     tags:
 *       - Reputation
 *     summary: Get public reputation metrics and tier for an eligible vendor
 *     responses:
 *       200:
 *         description: Public vendor reputation retrieved
 */
publicVendorReputationRouter.get(
  '/:slug/reputation',
  validateRequest({ params: vendorSlugParamSchema }),
  getPublicVendorReputation
);

/**
 * @openapi
 * /admin/reputation/vendors/{vendorId}/recompute:
 *   post:
 *     tags:
 *       - Reputation
 *     summary: Admin triggers reputation recalculation and snapshot for a vendor
 *     responses:
 *       200:
 *         description: Vendor reputation recomputed
 */
adminReputationRouter.post(
  '/vendors/:vendorId/recompute',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ params: vendorIdParamSchema }),
  adminRecomputeVendorReputation
);

/**
 * @openapi
 * /admin/reputation/recompute-all:
 *   post:
 *     tags:
 *       - Reputation
 *     summary: Admin triggers reputation recalculation across all vendors
 *     responses:
 *       200:
 *         description: All vendor reputations recomputed
 */
adminReputationRouter.post(
  '/recompute-all',
  requireAuth,
  requireRoles(Role.ADMIN),
  adminRecomputeAllReputations
);

export {
  adminReputationRouter,
  publicVendorReputationRouter,
  vendorReputationRouter,
};
