import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bookingIdParamSchema } from '../bookings/bookings.validator.js';
import { paymentsService } from './payments.service.js';
import {
  initiateAdvancePaymentBodySchema,
  initiateBalancePaymentBodySchema,
  paymentIdParamSchema,
  paymentWebhookPayloadSchema,
  verifyRazorpayCheckoutBodySchema,
  webhookProviderParamSchema,
} from './payments.validator.js';

export async function initiateAdvancePayment(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = initiateAdvancePaymentBodySchema.parse(req.body ?? {});
  const headerKey = req.header('idempotency-key') ?? undefined;

  const result = await paymentsService.initiateAdvancePayment(
    req.auth.user.id,
    bookingId,
    body,
    headerKey
  );

  sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Existing advance payment order returned'
      : 'Advance payment initiated successfully',
    data: result.payment,
  });
}

export async function initiateBalancePayment(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = initiateBalancePaymentBodySchema.parse(req.body ?? {});
  const headerKey = req.header('idempotency-key') ?? undefined;

  const result = await paymentsService.initiateBalancePayment(
    req.auth.user.id,
    bookingId,
    body,
    headerKey
  );

  sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Existing balance payment order returned'
      : 'Balance payment initiated successfully',
    data: result.payment,
  });
}

export async function listBookingPayments(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const payments = await paymentsService.listBookingPayments(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking payments retrieved successfully',
    data: payments,
  });
}

export async function getPaymentById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { paymentId } = paymentIdParamSchema.parse(req.params);
  const payment = await paymentsService.getPaymentById(
    req.auth.user.id,
    paymentId
  );
  sendSuccess(res, {
    message: 'Payment retrieved successfully',
    data: payment,
  });
}

export async function verifyRazorpayCheckout(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const body = verifyRazorpayCheckoutBodySchema.parse(req.body);
  const result = await paymentsService.verifyRazorpayCheckout(
    req.auth.user.id,
    body
  );
  sendSuccess(res, {
    message: 'Razorpay payment verified successfully',
    data: result,
  });
}

export async function handlePaymentWebhook(
  req: Request,
  res: Response
): Promise<void> {
  const { provider } = webhookProviderParamSchema.parse(req.params);
  const payload = paymentWebhookPayloadSchema.parse(req.body);
  const rawBody = req.rawBody ?? JSON.stringify(req.body);
  const signature =
    req.header('x-razorpay-signature') ??
    req.header('x-payment-signature') ??
    undefined;

  const result = await paymentsService.processWebhook({
    providerName: provider,
    rawBody,
    signature,
    payload,
  });

  sendSuccess(res, {
    message: 'Webhook processed successfully',
    data: result,
  });
}
