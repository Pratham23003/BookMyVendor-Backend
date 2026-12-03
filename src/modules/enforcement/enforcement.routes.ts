import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  adminUnpublishVendor,
  banVendor,
  issueVendorPenalty,
  listVendorPenalties,
  reinstateVendor,
  revokeVendorPenalty,
  revokeVendorVerification,
  suspendVendor,
} from './enforcement.controller.js';
import {
  issuePenaltyBodySchema,
  penaltyParamsSchema,
  reasonBodySchema,
  suspendVendorBodySchema,
  vendorIdParamSchema,
} from './enforcement.schema.js';

const adminVendorsRouter = Router();

adminVendorsRouter.use(requireAuth, requireRoles(Role.ADMIN));

/**
 * @openapi
 * /admin/vendors/{vendorId}/revoke-verification:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Revoke vendor verification badge and remove publication eligibility
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Verification revoked }
 */
adminVendorsRouter.post(
  '/:vendorId/revoke-verification',
  validateRequest({ params: vendorIdParamSchema, body: reasonBodySchema }),
  revokeVendorVerification
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/unpublish:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Administratively unpublish a vendor
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Vendor unpublished }
 */
adminVendorsRouter.post(
  '/:vendorId/unpublish',
  validateRequest({ params: vendorIdParamSchema, body: reasonBodySchema }),
  adminUnpublishVendor
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/suspend:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Suspend vendor operations (temporary or indefinite)
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Vendor suspended }
 */
adminVendorsRouter.post(
  '/:vendorId/suspend',
  validateRequest({ params: vendorIdParamSchema, body: suspendVendorBodySchema }),
  suspendVendor
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/reinstate:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Reinstate a suspended vendor (does not restore revoked verification)
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Vendor reinstated }
 */
adminVendorsRouter.post(
  '/:vendorId/reinstate',
  validateRequest({ params: vendorIdParamSchema, body: reasonBodySchema }),
  reinstateVendor
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/ban:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Permanently ban a vendor while preserving history
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Vendor permanently banned }
 */
adminVendorsRouter.post(
  '/:vendorId/ban',
  validateRequest({ params: vendorIdParamSchema, body: reasonBodySchema }),
  banVendor
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/penalties:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Issue a warning, ranking penalty, or booking restriction
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201: { description: Penalty issued }
 */
adminVendorsRouter.post(
  '/:vendorId/penalties',
  validateRequest({ params: vendorIdParamSchema, body: issuePenaltyBodySchema }),
  issueVendorPenalty
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/penalties:
 *   get:
 *     tags: [Admin Enforcement]
 *     summary: List vendor penalty history and active restrictions
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Penalties retrieved }
 */
adminVendorsRouter.get(
  '/:vendorId/penalties',
  validateRequest({ params: vendorIdParamSchema }),
  listVendorPenalties
);

/**
 * @openapi
 * /admin/vendors/{vendorId}/penalties/{penaltyId}/revoke:
 *   post:
 *     tags: [Admin Enforcement]
 *     summary: Revoke an active vendor penalty
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: penaltyId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Penalty revoked }
 */
adminVendorsRouter.post(
  '/:vendorId/penalties/:penaltyId/revoke',
  validateRequest({ params: penaltyParamsSchema, body: reasonBodySchema }),
  revokeVendorPenalty
);

export { adminVendorsRouter };
