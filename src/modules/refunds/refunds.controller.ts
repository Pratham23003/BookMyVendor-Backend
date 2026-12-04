import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bookingIdParamSchema } from '../bookings/bookings.validator.js';
import { refundsService } from './refunds.service.js';
import {
  adminCancelBookingBodySchema,
  initiateRefundBodySchema,
  refundIdParamSchema,
} from './refunds.validator.js';

export async function initiateBookingRefunds(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = initiateRefundBodySchema.parse(req.body ?? {});
  const headerKey = req.header('idempotency-key') ?? undefined;

  const result = await refundsService.initiateBookingRefunds(
    req.auth.user.id,
    req.auth.user.roles,
    bookingId,
    body,
    headerKey
  );

  sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Existing refund records returned'
      : 'Refunds initiated and awaiting provider confirmation',
    data: result.refunds,
  });
}

export async function listBookingRefunds(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const refunds = await refundsService.listBookingRefunds(
    req.auth.user.id,
    req.auth.user.roles,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking refunds retrieved successfully',
    data: refunds,
  });
}

export async function getRefundById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { refundId } = refundIdParamSchema.parse(req.params);
  const refund = await refundsService.getRefundById(
    req.auth.user.id,
    req.auth.user.roles,
    refundId
  );
  sendSuccess(res, {
    message: 'Refund retrieved successfully',
    data: refund,
  });
}

export async function adminCancelBooking(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = adminCancelBookingBodySchema.parse(req.body);
  const booking = await refundsService.adminCancelBooking(
    req.auth.user.id,
    bookingId,
    body
  );
  sendSuccess(res, {
    message: 'Booking cancelled by administrator',
    data: booking,
  });
}
