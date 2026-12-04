import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import {
  uploadRateLimiter,
  uploadSingleImage,
} from '../../middlewares/upload.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { portfolioRouter } from '../portfolio/portfolio.routes.js';
import { servicesRouter } from '../services/services.routes.js';
import { vendorBookingsRouter } from '../bookings/bookings.routes.js';
import { vendorEnquiriesRouter } from '../enquiries/enquiries.routes.js';
import {
  vendorEarningsRouter,
  vendorSettlementsRouter,
} from '../settlements/settlements.routes.js';
import { vendorReviewsRouter } from '../reviews/reviews.routes.js';
import { vendorReputationRouter } from '../reputation/reputation.routes.js';
import { vendorAppealsRouter } from '../disputes/disputes.routes.js';
import { vendorVerificationRouter } from '../verification/verification.routes.js';
import {
  deleteVendorCover,
  deleteVendorLogo,
  getMyVendorProfile,
  onboardVendor,
  publishMyVendorProfile,
  unpublishMyVendorProfile,
  updateMyVendorProfile,
  uploadVendorCover,
  uploadVendorLogo,
} from './vendors.controller.js';
import {
  onboardVendorSchema,
  updateVendorProfileSchema,
} from './vendors.validator.js';

const vendorsRouter = Router();

/**
 * @openapi
 * /vendors/onboard:
 *   post:
 *     tags:
 *       - Vendors
 *     summary: Onboard authenticated user as a vendor
 *     description: Creates a single vendor business for the authenticated user and assigns the VENDOR role atomically while preserving CONSUMER.
 *     responses:
 *       201:
 *         description: Vendor onboarding completed successfully
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Account suspended or banned
 *       409:
 *         description: User already owns a vendor business
 */
vendorsRouter.post(
  '/onboard',
  requireAuth,
  validateRequest({ body: onboardVendorSchema }),
  onboardVendor
);

/**
 * @openapi
 * /vendors/me:
 *   get:
 *     tags:
 *       - Vendors
 *     summary: Get authenticated vendor's own business profile
 *     responses:
 *       200:
 *         description: Vendor profile retrieved successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: VENDOR role required
 *       404:
 *         description: Vendor profile not found
 */
vendorsRouter.get(
  '/me',
  requireAuth,
  requireRoles(Role.VENDOR),
  getMyVendorProfile
);

/**
 * @openapi
 * /vendors/me:
 *   patch:
 *     tags:
 *       - Vendors
 *     summary: Update authenticated vendor's own business profile
 *     description: Updates editable business details. Protected fields (verificationStatus, isPublished, operationalStatus) cannot be modified.
 *     responses:
 *       200:
 *         description: Vendor profile updated successfully
 *       400:
 *         description: Validation failed
 *       403:
 *         description: VENDOR role required or vendor suspended/inactive
 */
vendorsRouter.patch(
  '/me',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ body: updateVendorProfileSchema }),
  updateMyVendorProfile
);

/**
 * @openapi
 * /vendors/me/logo:
 *   post:
 *     tags:
 *       - Vendors
 *     summary: Upload or replace vendor business logo
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Vendor logo updated successfully
 *       400:
 *         description: Invalid image or size exceeded
 *       429:
 *         description: Upload rate limit exceeded
 */
vendorsRouter.post(
  '/me/logo',
  requireAuth,
  requireRoles(Role.VENDOR),
  uploadRateLimiter,
  uploadSingleImage('file'),
  uploadVendorLogo
);

/**
 * @openapi
 * /vendors/me/logo:
 *   delete:
 *     tags:
 *       - Vendors
 *     summary: Remove vendor business logo
 *     responses:
 *       200:
 *         description: Vendor logo removed successfully
 */
vendorsRouter.delete(
  '/me/logo',
  requireAuth,
  requireRoles(Role.VENDOR),
  deleteVendorLogo
);

/**
 * @openapi
 * /vendors/me/cover:
 *   post:
 *     tags:
 *       - Vendors
 *     summary: Upload or replace vendor business cover image
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Vendor cover image updated successfully
 */
vendorsRouter.post(
  '/me/cover',
  requireAuth,
  requireRoles(Role.VENDOR),
  uploadRateLimiter,
  uploadSingleImage('file'),
  uploadVendorCover
);

/**
 * @openapi
 * /vendors/me/cover:
 *   delete:
 *     tags:
 *       - Vendors
 *     summary: Remove vendor business cover image
 *     responses:
 *       200:
 *         description: Vendor cover image removed successfully
 */
vendorsRouter.delete(
  '/me/cover',
  requireAuth,
  requireRoles(Role.VENDOR),
  deleteVendorCover
);

/**
 * @openapi
 * /vendors/me/publish:
 *   post:
 *     tags:
 *       - Vendors
 *     summary: Publish verified vendor profile to marketplace
 *     responses:
 *       200:
 *         description: Vendor profile published successfully
 *       400:
 *         description: Vendor not eligible for publication
 */
vendorsRouter.post(
  '/me/publish',
  requireAuth,
  requireRoles(Role.VENDOR),
  publishMyVendorProfile
);

/**
 * @openapi
 * /vendors/me/unpublish:
 *   post:
 *     tags:
 *       - Vendors
 *     summary: Voluntarily unpublish vendor profile
 *     responses:
 *       200:
 *         description: Vendor profile unpublished successfully
 */
vendorsRouter.post(
  '/me/unpublish',
  requireAuth,
  requireRoles(Role.VENDOR),
  unpublishMyVendorProfile
);

vendorsRouter.use('/me/services', servicesRouter);
vendorsRouter.use('/me/portfolio', portfolioRouter);
vendorsRouter.use('/me/verification', vendorVerificationRouter);
vendorsRouter.use('/me/enquiries', vendorEnquiriesRouter);
vendorsRouter.use('/me/bookings', vendorBookingsRouter);
vendorsRouter.use('/me/earnings', vendorEarningsRouter);
vendorsRouter.use('/me/settlements', vendorSettlementsRouter);
vendorsRouter.use('/me/reviews', vendorReviewsRouter);
vendorsRouter.use('/me/reputation', vendorReputationRouter);
vendorsRouter.use('/me/appeals', vendorAppealsRouter);

export { vendorsRouter };
