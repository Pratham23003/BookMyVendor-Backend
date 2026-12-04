import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bookingsService } from './bookings.service.js';
import {
  bookingIdParamSchema,
  bookingReasonBodySchema,
  listBookingsQuerySchema,
} from './bookings.validator.js';

export async function listMyConsumerBookings(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listBookingsQuerySchema.parse(req.query);
  const result = await bookingsService.listConsumerBookings(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Consumer bookings retrieved successfully',
    data: result,
  });
}

export async function listMyVendorBookings(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listBookingsQuerySchema.parse(req.query);
  const result = await bookingsService.listVendorBookings(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor bookings retrieved successfully',
    data: result,
  });
}

export async function getBookingById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const booking = await bookingsService.getBookingById(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking retrieved successfully',
    data: booking,
  });
}

export async function approveBooking(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const booking = await bookingsService.approveBooking(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking approved; awaiting initial payment within 30 minutes',
    data: booking,
  });
}

export async function rejectBooking(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = bookingReasonBodySchema.parse(req.body ?? {});
  const booking = await bookingsService.rejectBooking(
    req.auth.user.id,
    bookingId,
    body
  );
  sendSuccess(res, {
    message: 'Booking rejected successfully',
    data: booking,
  });
}

export async function cancelBooking(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = bookingReasonBodySchema.parse(req.body ?? {});
  const booking = await bookingsService.cancelBooking(
    req.auth.user.id,
    bookingId,
    body
  );
  sendSuccess(res, {
    message: 'Booking cancelled successfully',
    data: booking,
  });
}

export async function markBookingDelivered(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const booking = await bookingsService.markDelivered(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking marked as delivered; awaiting consumer completion confirmation',
    data: booking,
  });
}

export async function confirmBookingCompletion(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const booking = await bookingsService.confirmCompletion(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking completion confirmed',
    data: booking,
  });
}

export async function getBookingHistory(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const history = await bookingsService.getBookingHistory(
    req.auth.user.id,
    bookingId
  );
  sendSuccess(res, {
    message: 'Booking status history retrieved successfully',
    data: history,
  });
}
