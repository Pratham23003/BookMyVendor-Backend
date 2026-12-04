import { z } from 'zod';

export const paymentIdParamSchema = z.object({
  paymentId: z.string().uuid('Invalid paymentId format'),
});

export const initiateAdvancePaymentBodySchema = z
  .object({
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .optional()
  .default({});

export const initiateBalancePaymentBodySchema = z
  .object({
    amountMinor: z.number().int().positive().optional(),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .optional()
  .default({});

export const webhookProviderParamSchema = z.object({
  provider: z.string().trim().min(2).max(50),
});

export const paymentWebhookPayloadSchema = z
  .object({
    eventId: z.string().trim().min(2).max(150),
    eventType: z.enum([
      'payment.succeeded',
      'payment.failed',
      'refund.succeeded',
      'refund.failed',
      'payout.succeeded',
      'payout.failed',
    ]),
    providerOrderId: z.string().trim().min(2).max(150).optional(),
    providerPaymentId: z.string().trim().min(2).max(150).optional(),
    providerRefundId: z.string().trim().min(2).max(150).optional(),
    providerPayoutId: z.string().trim().min(2).max(150).optional(),
    amountMinor: z.number().int().positive(),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    failureReason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.eventType === 'payment.succeeded' ||
        data.eventType === 'payment.failed') &&
      !data.providerOrderId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['providerOrderId'],
        message: 'providerOrderId is required for payment events',
      });
    }
    if (
      (data.eventType === 'refund.succeeded' ||
        data.eventType === 'refund.failed') &&
      !data.providerRefundId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['providerRefundId'],
        message: 'providerRefundId is required for refund events',
      });
    }
    if (
      (data.eventType === 'payout.succeeded' ||
        data.eventType === 'payout.failed') &&
      !data.providerPayoutId
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['providerPayoutId'],
        message: 'providerPayoutId is required for payout events',
      });
    }
  });

export const verifyRazorpayCheckoutBodySchema = z.object({
  razorpayOrderId: z.string().trim().min(5).max(150),
  razorpayPaymentId: z.string().trim().min(5).max(150),
  razorpaySignature: z.string().trim().min(10).max(256),
});

export type InitiateAdvancePaymentInput = z.infer<
  typeof initiateAdvancePaymentBodySchema
>;
export type InitiateBalancePaymentInput = z.infer<
  typeof initiateBalancePaymentBodySchema
>;
export type PaymentWebhookPayload = z.infer<typeof paymentWebhookPayloadSchema>;
export type VerifyRazorpayCheckoutInput = z.infer<
  typeof verifyRazorpayCheckoutBodySchema
>;
