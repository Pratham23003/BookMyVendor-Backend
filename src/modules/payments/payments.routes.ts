import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  getPaymentById,
  handlePaymentWebhook,
  verifyRazorpayCheckout,
} from './payments.controller.js';
import {
  paymentIdParamSchema,
  paymentWebhookPayloadSchema,
  verifyRazorpayCheckoutBodySchema,
  webhookProviderParamSchema,
} from './payments.validator.js';

const paymentsRouter = Router();
const paymentWebhooksRouter = Router();

/**
 * @openapi
 * /payments/{paymentId}:
 *   get:
 *     tags:
 *       - Payments
 *     summary: Get a payment transaction by ID for an authorized booking participant
 *     parameters:
 *       - in: path
 *         name: paymentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Payment retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Payment not found
 */
paymentsRouter.post(
  '/razorpay/verify',
  requireAuth,
  validateRequest({ body: verifyRazorpayCheckoutBodySchema }),
  verifyRazorpayCheckout
);

paymentsRouter.get(
  '/:paymentId',
  requireAuth,
  validateRequest({ params: paymentIdParamSchema }),
  getPaymentById
);

/**
 * @openapi
 * /webhooks/payments/{provider}:
 *   post:
 *     tags:
 *       - Payments
 *     summary: Receive and verify signed payment provider webhook events
 *     parameters:
 *       - in: path
 *         name: provider
 *         required: true
 *         schema: { type: string, example: dev-test }
 *       - in: header
 *         name: x-payment-signature
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Webhook processed or deduplicated
 *       401:
 *         description: Invalid webhook signature
 *       503:
 *         description: Live payment provider not configured in production
 */
paymentWebhooksRouter.post(
  '/payments/:provider',
  validateRequest({
    params: webhookProviderParamSchema,
    body: paymentWebhookPayloadSchema,
  }),
  handlePaymentWebhook
);

export { paymentsRouter, paymentWebhooksRouter };
