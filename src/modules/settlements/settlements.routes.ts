import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  completeAdminSettlement,
  createAdminSettlement,
  failAdminSettlement,
  getAdminSettlementById,
  getPlatformSettings,
  getVendorSettlementById,
  listAdminEarnings,
  listAdminSettlements,
  listVendorEarnings,
  listVendorSettlements,
  updatePlatformSettings,
} from './settlements.controller.js';
import {
  createSettlementBodySchema,
  failSettlementBodySchema,
  listEarningsQuerySchema,
  listSettlementsQuerySchema,
  settlementIdParamSchema,
  updatePlatformSettingsBodySchema,
} from './settlements.validator.js';

const vendorEarningsRouter = Router();
const vendorSettlementsRouter = Router();
const adminPlatformSettingsRouter = Router();
const adminEarningsRouter = Router();
const adminSettlementsRouter = Router();

/**
 * @openapi
 * /vendors/me/earnings:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: List authenticated vendor's earnings and commission summary
 *     responses:
 *       200:
 *         description: Vendor earnings retrieved
 */
vendorEarningsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listEarningsQuerySchema }),
  listVendorEarnings
);

/**
 * @openapi
 * /vendors/me/settlements:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: List authenticated vendor's settlement payouts
 *     responses:
 *       200:
 *         description: Vendor settlements retrieved
 */
vendorSettlementsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listSettlementsQuerySchema }),
  listVendorSettlements
);

/**
 * @openapi
 * /vendors/me/settlements/{settlementId}:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: Get settlement details for authenticated vendor
 *     responses:
 *       200:
 *         description: Vendor settlement retrieved
 */
vendorSettlementsRouter.get(
  '/:settlementId',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ params: settlementIdParamSchema }),
  getVendorSettlementById
);

/**
 * @openapi
 * /admin/platform-settings:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: Get platform commission settings
 *     responses:
 *       200:
 *         description: Platform settings retrieved
 */
adminPlatformSettingsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  getPlatformSettings
);

/**
 * @openapi
 * /admin/platform-settings:
 *   patch:
 *     tags:
 *       - Settlements
 *     summary: Update platform commission rate (basis points)
 *     responses:
 *       200:
 *         description: Platform settings updated
 */
adminPlatformSettingsRouter.patch(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ body: updatePlatformSettingsBodySchema }),
  updatePlatformSettings
);

/**
 * @openapi
 * /admin/earnings:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: List all vendor earnings and platform commission totals
 *     responses:
 *       200:
 *         description: Platform earnings retrieved
 */
adminEarningsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listEarningsQuerySchema }),
  listAdminEarnings
);

/**
 * @openapi
 * /admin/settlements:
 *   post:
 *     tags:
 *       - Settlements
 *     summary: Initiate a settlement payout batch for a vendor's available earnings
 *     responses:
 *       201:
 *         description: Settlement initiated
 */
adminSettlementsRouter.post(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ body: createSettlementBodySchema }),
  createAdminSettlement
);

/**
 * @openapi
 * /admin/settlements:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: List all platform settlements
 *     responses:
 *       200:
 *         description: Platform settlements retrieved
 */
adminSettlementsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listSettlementsQuerySchema }),
  listAdminSettlements
);

/**
 * @openapi
 * /admin/settlements/{settlementId}:
 *   get:
 *     tags:
 *       - Settlements
 *     summary: Get settlement details by ID
 *     responses:
 *       200:
 *         description: Settlement retrieved
 */
adminSettlementsRouter.get(
  '/:settlementId',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ params: settlementIdParamSchema }),
  getAdminSettlementById
);

/**
 * @openapi
 * /admin/settlements/{settlementId}/complete:
 *   post:
 *     tags:
 *       - Settlements
 *     summary: Mark a processing settlement as completed and settle linked earnings
 *     responses:
 *       200:
 *         description: Settlement completed
 */
adminSettlementsRouter.post(
  '/:settlementId/complete',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ params: settlementIdParamSchema }),
  completeAdminSettlement
);

/**
 * @openapi
 * /admin/settlements/{settlementId}/fail:
 *   post:
 *     tags:
 *       - Settlements
 *     summary: Mark a processing settlement as failed and release linked earnings
 *     responses:
 *       200:
 *         description: Settlement marked failed
 */
adminSettlementsRouter.post(
  '/:settlementId/fail',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: settlementIdParamSchema,
    body: failSettlementBodySchema,
  }),
  failAdminSettlement
);

export {
  adminEarningsRouter,
  adminPlatformSettingsRouter,
  adminSettlementsRouter,
  vendorEarningsRouter,
  vendorSettlementsRouter,
};
