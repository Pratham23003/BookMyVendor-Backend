import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  listSavedVendors,
  removeSavedVendor,
  saveVendor,
} from './saved-vendors.controller.js';
import {
  listSavedVendorsQuerySchema,
  savedVendorParamSchema,
} from './saved-vendors.validator.js';

const savedVendorsRouter = Router();

/**
 * @openapi
 * /users/me/saved-vendors/{vendorId}:
 *   post:
 *     tags:
 *       - Saved Vendors
 *     summary: Save an eligible vendor to the authenticated user's saved list
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Vendor saved successfully
 *       401:
 *         description: Authentication required
 *       404:
 *         description: Vendor not found or not available
 */
savedVendorsRouter.post(
  '/me/saved-vendors/:vendorId',
  requireAuth,
  validateRequest({ params: savedVendorParamSchema }),
  saveVendor
);

/**
 * @openapi
 * /users/me/saved-vendors:
 *   get:
 *     tags:
 *       - Saved Vendors
 *     summary: List the authenticated user's saved vendors
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Saved vendors retrieved successfully
 *       401:
 *         description: Authentication required
 */
savedVendorsRouter.get(
  '/me/saved-vendors',
  requireAuth,
  validateRequest({ query: listSavedVendorsQuerySchema }),
  listSavedVendors
);

/**
 * @openapi
 * /users/me/saved-vendors/{vendorId}:
 *   delete:
 *     tags:
 *       - Saved Vendors
 *     summary: Remove a vendor from the authenticated user's saved list
 *     parameters:
 *       - in: path
 *         name: vendorId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Vendor removed from saved list
 *       401:
 *         description: Authentication required
 *       404:
 *         description: Saved vendor not found
 */
savedVendorsRouter.delete(
  '/me/saved-vendors/:vendorId',
  requireAuth,
  validateRequest({ params: savedVendorParamSchema }),
  removeSavedVendor
);

export { savedVendorsRouter };
