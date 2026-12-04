import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { vendorSlugParamSchema } from '../discovery/discovery.validator.js';
import {
  listAdminReviews,
  listMyConsumerReviews,
  listMyVendorReviews,
  listPublicVendorReviews,
  moderateAdminReview,
  replyToReview,
  updateMyReview,
} from './reviews.controller.js';
import {
  listAdminReviewsQuerySchema,
  listMyReviewsQuerySchema,
  listPublicVendorReviewsQuerySchema,
  moderateReviewBodySchema,
  reviewIdParamSchema,
  updateReviewBodySchema,
  vendorReplyBodySchema,
} from './reviews.validator.js';

const reviewsRouter = Router();
const vendorReviewsRouter = Router();
const publicVendorReviewsRouter = Router();
const adminReviewsRouter = Router();

/**
 * @openapi
 * /reviews/me:
 *   get:
 *     tags:
 *       - Reviews
 *     summary: List authenticated consumer's submitted reviews
 *     responses:
 *       200:
 *         description: Consumer reviews retrieved
 */
reviewsRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listMyReviewsQuerySchema }),
  listMyConsumerReviews
);

/**
 * @openapi
 * /reviews/{reviewId}:
 *   patch:
 *     tags:
 *       - Reviews
 *     summary: Update consumer's own published review
 *     responses:
 *       200:
 *         description: Review updated successfully
 */
reviewsRouter.patch(
  '/:reviewId',
  requireAuth,
  validateRequest({
    params: reviewIdParamSchema,
    body: updateReviewBodySchema,
  }),
  updateMyReview
);

/**
 * @openapi
 * /reviews/{reviewId}/reply:
 *   post:
 *     tags:
 *       - Reviews
 *     summary: Vendor posts or updates an official reply to a published review
 *     responses:
 *       200:
 *         description: Vendor reply posted successfully
 */
reviewsRouter.post(
  '/:reviewId/reply',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: reviewIdParamSchema,
    body: vendorReplyBodySchema,
  }),
  replyToReview
);

/**
 * @openapi
 * /vendors/me/reviews:
 *   get:
 *     tags:
 *       - Reviews
 *     summary: List reviews received by authenticated vendor
 *     responses:
 *       200:
 *         description: Vendor reviews retrieved
 */
vendorReviewsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listMyReviewsQuerySchema }),
  listMyVendorReviews
);

/**
 * @openapi
 * /vendors/{slug}/reviews:
 *   get:
 *     tags:
 *       - Reviews
 *     summary: List public published reviews and rating summary for an eligible vendor
 *     responses:
 *       200:
 *         description: Public vendor reviews retrieved
 */
publicVendorReviewsRouter.get(
  '/:slug/reviews',
  validateRequest({
    params: vendorSlugParamSchema,
    query: listPublicVendorReviewsQuerySchema,
  }),
  listPublicVendorReviews
);

/**
 * @openapi
 * /admin/reviews:
 *   get:
 *     tags:
 *       - Reviews
 *     summary: Admin list reviews with optional status/vendor/rating filters
 *     responses:
 *       200:
 *         description: Platform reviews retrieved
 */
adminReviewsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listAdminReviewsQuerySchema }),
  listAdminReviews
);

/**
 * @openapi
 * /admin/reviews/{reviewId}/moderate:
 *   post:
 *     tags:
 *       - Reviews
 *     summary: Admin hides, removes, or restores a review and recalculates vendor rating
 *     responses:
 *       200:
 *         description: Review moderation updated
 */
adminReviewsRouter.post(
  '/:reviewId/moderate',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: reviewIdParamSchema,
    body: moderateReviewBodySchema,
  }),
  moderateAdminReview
);

export {
  adminReviewsRouter,
  publicVendorReviewsRouter,
  reviewsRouter,
  vendorReviewsRouter,
};
