import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  approveBooking,
  cancelBooking,
  confirmBookingCompletion,
  getBookingById,
  getBookingHistory,
  listMyConsumerBookings,
  listMyVendorBookings,
  markBookingDelivered,
  rejectBooking,
} from './bookings.controller.js';
import {
  initiateAdvancePayment,
  initiateBalancePayment,
  listBookingPayments,
} from '../payments/payments.controller.js';
import {
  initiateAdvancePaymentBodySchema,
  initiateBalancePaymentBodySchema,
} from '../payments/payments.validator.js';
import {
  initiateBookingRefunds,
  listBookingRefunds,
} from '../refunds/refunds.controller.js';
import { initiateRefundBodySchema } from '../refunds/refunds.validator.js';
import { createBookingReview } from '../reviews/reviews.controller.js';
import { createReviewBodySchema } from '../reviews/reviews.validator.js';
import { openBookingDispute } from '../disputes/disputes.controller.js';
import { openDisputeBodySchema } from '../disputes/disputes.validator.js';
import {
  bookingIdParamSchema,
  bookingReasonBodySchema,
  listBookingsQuerySchema,
} from './bookings.validator.js';

const bookingsRouter = Router();
const vendorBookingsRouter = Router();

/**
 * @openapi
 * /bookings/me:
 *   get:
 *     tags:
 *       - Bookings
 *     summary: List authenticated consumer's bookings
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING_APPROVAL, AWAITING_PAYMENT, CONFIRMED, IN_PROGRESS, COMPLETED, REJECTED, CANCELLED, EXPIRED]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Consumer bookings retrieved successfully
 */
bookingsRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listBookingsQuerySchema }),
  listMyConsumerBookings
);

/**
 * @openapi
 * /bookings/{bookingId}:
 *   get:
 *     tags:
 *       - Bookings
 *     summary: Get a booking by ID for an authorized consumer or vendor participant
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Booking not found
 */
bookingsRouter.get(
  '/:bookingId',
  requireAuth,
  validateRequest({ params: bookingIdParamSchema }),
  getBookingById
);

/**
 * @openapi
 * /bookings/{bookingId}/approve:
 *   post:
 *     tags:
 *       - Bookings
 *     summary: Vendor approves booking within 24h (transitions to AWAITING_PAYMENT with 30m deadline)
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking approved successfully
 *       403:
 *         description: VENDOR role and target ownership required
 *       409:
 *         description: Invalid status or approval deadline expired
 */
bookingsRouter.post(
  '/:bookingId/approve',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ params: bookingIdParamSchema }),
  approveBooking
);

/**
 * @openapi
 * /bookings/{bookingId}/reject:
 *   post:
 *     tags:
 *       - Bookings
 *     summary: Vendor rejects a PENDING_APPROVAL booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking rejected successfully
 */
bookingsRouter.post(
  '/:bookingId/reject',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: bookingIdParamSchema,
    body: bookingReasonBodySchema,
  }),
  rejectBooking
);

/**
 * @openapi
 * /bookings/{bookingId}/cancel:
 *   post:
 *     tags:
 *       - Bookings
 *     summary: Consumer or vendor cancels a booking (computes cancellation policy refund snapshot)
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking cancelled successfully
 */
bookingsRouter.post(
  '/:bookingId/cancel',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: bookingReasonBodySchema,
  }),
  cancelBooking
);

/**
 * @openapi
 * /bookings/{bookingId}/mark-delivered:
 *   post:
 *     tags:
 *       - Bookings
 *     summary: Vendor marks a CONFIRMED booking as delivered
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking marked as delivered
 */
bookingsRouter.post(
  '/:bookingId/mark-delivered',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ params: bookingIdParamSchema }),
  markBookingDelivered
);

/**
 * @openapi
 * /bookings/{bookingId}/confirm-completion:
 *   post:
 *     tags:
 *       - Bookings
 *     summary: Consumer confirms completion of a delivered booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking completion confirmed
 */
bookingsRouter.post(
  '/:bookingId/confirm-completion',
  requireAuth,
  validateRequest({ params: bookingIdParamSchema }),
  confirmBookingCompletion
);

/**
 * @openapi
 * /bookings/{bookingId}/history:
 *   get:
 *     tags:
 *       - Bookings
 *     summary: Get booking status transition history
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking history retrieved successfully
 */
bookingsRouter.get(
  '/:bookingId/history',
  requireAuth,
  validateRequest({ params: bookingIdParamSchema }),
  getBookingHistory
);

/**
 * @openapi
 * /bookings/{bookingId}/payments/advance:
 *   post:
 *     tags:
 *       - Payments
 *     summary: Initiate required advance payment for an AWAITING_PAYMENT booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Advance payment initiated
 *       200:
 *         description: Idempotent replay of existing advance payment order
 *       409:
 *         description: Booking expired or invalid status
 */
bookingsRouter.post(
  '/:bookingId/payments/advance',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: initiateAdvancePaymentBodySchema,
  }),
  initiateAdvancePayment
);

/**
 * @openapi
 * /bookings/{bookingId}/payments/balance:
 *   post:
 *     tags:
 *       - Payments
 *     summary: Initiate remaining balance payment for a CONFIRMED or IN_PROGRESS booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Balance payment initiated
 *       400:
 *         description: Requested amount exceeds remaining payable balance
 *       409:
 *         description: Booking already fully paid or invalid status
 */
bookingsRouter.post(
  '/:bookingId/payments/balance',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: initiateBalancePaymentBodySchema,
  }),
  initiateBalancePayment
);

/**
 * @openapi
 * /bookings/{bookingId}/payments:
 *   get:
 *     tags:
 *       - Payments
 *     summary: List payment transactions for a booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking payments retrieved successfully
 */
bookingsRouter.get(
  '/:bookingId/payments',
  requireAuth,
  validateRequest({ params: bookingIdParamSchema }),
  listBookingPayments
);

/**
 * @openapi
 * /bookings/{bookingId}/refunds:
 *   post:
 *     tags:
 *       - Refunds
 *     summary: Initiate refund allocation across settled payments for a cancelled or expired-late-paid booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Refunds initiated and awaiting provider confirmation
 *       200:
 *         description: Idempotent replay of existing refund records
 *       409:
 *         description: Booking not eligible for refund
 */
bookingsRouter.post(
  '/:bookingId/refunds',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: initiateRefundBodySchema,
  }),
  initiateBookingRefunds
);

/**
 * @openapi
 * /bookings/{bookingId}/refunds:
 *   get:
 *     tags:
 *       - Refunds
 *     summary: List refund transactions for a booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Booking refunds retrieved successfully
 */
bookingsRouter.get(
  '/:bookingId/refunds',
  requireAuth,
  validateRequest({ params: bookingIdParamSchema }),
  listBookingRefunds
);

/**
 * @openapi
 * /bookings/{bookingId}/reviews:
 *   post:
 *     tags:
 *       - Reviews
 *     summary: Consumer submits a verified review for a completed booking
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Review submitted successfully
 */
bookingsRouter.post(
  '/:bookingId/reviews',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: createReviewBodySchema,
  }),
  createBookingReview
);

/**
 * @openapi
 * /bookings/{bookingId}/disputes:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Open a booking dispute as the consumer or assigned vendor
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Dispute opened successfully
 */
bookingsRouter.post(
  '/:bookingId/disputes',
  requireAuth,
  validateRequest({
    params: bookingIdParamSchema,
    body: openDisputeBodySchema,
  }),
  openBookingDispute
);

/**
 * @openapi
 * /vendors/me/bookings:
 *   get:
 *     tags:
 *       - Bookings
 *     summary: List authenticated vendor's bookings
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING_APPROVAL, AWAITING_PAYMENT, CONFIRMED, IN_PROGRESS, COMPLETED, REJECTED, CANCELLED, EXPIRED]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Vendor bookings retrieved successfully
 */
vendorBookingsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listBookingsQuerySchema }),
  listMyVendorBookings
);

export { bookingsRouter, vendorBookingsRouter };
