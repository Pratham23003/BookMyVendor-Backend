import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bookingIdParamSchema } from '../bookings/bookings.validator.js';
import { vendorSlugParamSchema } from '../discovery/discovery.validator.js';
import { reviewsService } from './reviews.service.js';
import {
  createReviewBodySchema,
  listAdminReviewsQuerySchema,
  listMyReviewsQuerySchema,
  listPublicVendorReviewsQuerySchema,
  moderateReviewBodySchema,
  reviewIdParamSchema,
  updateReviewBodySchema,
  vendorReplyBodySchema,
} from './reviews.validator.js';

export async function createBookingReview(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = createReviewBodySchema.parse(req.body);
  const data = await reviewsService.createBookingReview(
    req.auth.user.id,
    bookingId,
    body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Review submitted successfully',
    data,
  });
}

export async function listMyConsumerReviews(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listMyReviewsQuerySchema.parse(req.query);
  const data = await reviewsService.listMyConsumerReviews(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Consumer reviews retrieved',
    data,
  });
}

export async function updateMyReview(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { reviewId } = reviewIdParamSchema.parse(req.params);
  const body = updateReviewBodySchema.parse(req.body);
  const data = await reviewsService.updateMyReview(
    req.auth.user.id,
    reviewId,
    body
  );
  sendSuccess(res, {
    message: 'Review updated successfully',
    data,
  });
}

export async function replyToReview(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { reviewId } = reviewIdParamSchema.parse(req.params);
  const body = vendorReplyBodySchema.parse(req.body);
  const review = await reviewsService.replyToReview(
    req.auth.user.id,
    reviewId,
    body
  );
  sendSuccess(res, {
    message: 'Vendor reply posted successfully',
    data: review,
  });
}

export async function listMyVendorReviews(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listMyReviewsQuerySchema.parse(req.query);
  const data = await reviewsService.listMyVendorReviews(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor reviews retrieved',
    data,
  });
}

export async function listPublicVendorReviews(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = vendorSlugParamSchema.parse(req.params);
  const query = listPublicVendorReviewsQuerySchema.parse(req.query);
  const data = await reviewsService.listPublicVendorReviews(slug, query);
  sendSuccess(res, {
    message: 'Public vendor reviews retrieved',
    data,
  });
}

export async function listAdminReviews(
  req: Request,
  res: Response
): Promise<void> {
  const query = listAdminReviewsQuerySchema.parse(req.query);
  const data = await reviewsService.listAdminReviews(query);
  sendSuccess(res, {
    message: 'Platform reviews retrieved',
    data,
  });
}

export async function moderateAdminReview(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { reviewId } = reviewIdParamSchema.parse(req.params);
  const body = moderateReviewBodySchema.parse(req.body);
  const data = await reviewsService.moderateReview(
    req.auth.user.id,
    reviewId,
    body
  );
  sendSuccess(res, {
    message: 'Review moderation updated',
    data,
  });
}
