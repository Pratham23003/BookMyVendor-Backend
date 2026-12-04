import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { bookingIdParamSchema } from '../bookings/bookings.validator.js';
import {
  adminCancelBooking,
  getRefundById,
} from './refunds.controller.js';
import {
  adminCancelBookingBodySchema,
  refundIdParamSchema,
} from './refunds.validator.js';

const refundsRouter = Router();
const adminBookingsRouter = Router();

/**
 * @openapi
 * /refunds/{refundId}:
 *   get:
 *     tags:
 *       - Refunds
 *     summary: Get a refund transaction by ID
 *     parameters:
 *       - in: path
 *         name: refundId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Refund retrieved successfully
 */
refundsRouter.get(
  '/:refundId',
  requireAuth,
  validateRequest({ params: refundIdParamSchema }),
  getRefundById
);

/**
 * @openapi
 * /admin/bookings/{bookingId}/cancel:
 *   post:
 *     tags:
 *       - Refunds
 *     summary: Administrative booking cancellation with configurable refund percentage
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking cancelled by administrator
 */
adminBookingsRouter.post(
  '/:bookingId/cancel',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: bookingIdParamSchema,
    body: adminCancelBookingBodySchema,
  }),
  adminCancelBooking
);

export { adminBookingsRouter, refundsRouter };
