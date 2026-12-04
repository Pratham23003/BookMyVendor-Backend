import { prisma } from '../../config/database.js';
import {
  BookingStatus,
  NotificationCategory,
  ReviewStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditService } from '../audit/audit.service.js';
import { discoveryRepository } from '../discovery/discovery.repository.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { reputationService } from '../reputation/reputation.service.js';
import { reviewsRepository } from './reviews.repository.js';
import type {
  CreateReviewInput,
  ListAdminReviewsQuery,
  ListMyReviewsQuery,
  ListPublicVendorReviewsQuery,
  ModerateReviewInput,
  UpdateReviewInput,
  VendorReplyInput,
} from './reviews.validator.js';

export const reviewsService = {
  async createBookingReview(
    consumerId: string,
    bookingId: string,
    input: CreateReviewInput
  ) {
    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          consumerId: true,
          vendorId: true,
          status: true,
        },
      });

      if (!booking) {
        throw ApiError.notFound('Booking not found');
      }
      if (booking.consumerId !== consumerId) {
        throw ApiError.forbidden(
          'Only the consumer of this booking can leave a review'
        );
      }
      if (booking.status !== BookingStatus.COMPLETED) {
        throw ApiError.conflict(
          `Reviews can only be submitted for COMPLETED bookings (current status: ${booking.status})`
        );
      }

      await reviewsRepository.lockVendor(tx, booking.vendorId);

      const existing = await reviewsRepository.findByBookingId(booking.id, tx);
      if (existing) {
        throw ApiError.conflict('A review has already been submitted for this booking');
      }

      const created = await tx.review.create({
        data: {
          bookingId: booking.id,
          consumerId,
          vendorId: booking.vendorId,
          rating: input.rating,
          title: input.title ?? null,
          comment: input.comment,
          status: ReviewStatus.PUBLISHED,
        },
      });

      const aggregate = await reviewsRepository.recalculateVendorRatingTx(
        tx,
        booking.vendorId
      );
      await reputationService.recomputeVendorReputationTx(tx, booking.vendorId);

      const review = (await reviewsRepository.findById(created.id, tx))!;
      return {
        review,
        vendorAggregate: aggregate,
      };
    });

    await notificationsService.notifyUserSafely({
      userId: result.review.vendor.ownerId,
      category: NotificationCategory.REVIEW,
      type: 'REVIEW_RECEIVED',
      title: `New ${result.review.rating}-Star Review Received`,
      body: `A customer left a ${result.review.rating}-star review for booking ${result.review.booking.bookingReference}.`,
      actionUrl: '/vendors/me/reviews',
      entityType: 'Review',
      entityId: result.review.id,
    });

    return result;
  },

  async updateMyReview(
    consumerId: string,
    reviewId: string,
    input: UpdateReviewInput
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await reviewsRepository.findById(reviewId, tx);
      if (!existing) {
        throw ApiError.notFound('Review not found');
      }
      if (existing.consumerId !== consumerId) {
        throw ApiError.forbidden('You can only edit your own reviews');
      }
      if (existing.status !== ReviewStatus.PUBLISHED) {
        throw ApiError.conflict(
          `Reviews in status ${existing.status} cannot be edited`
        );
      }

      await reviewsRepository.lockVendor(tx, existing.vendorId);

      await tx.review.update({
        where: { id: existing.id },
        data: {
          ...(input.rating !== undefined ? { rating: input.rating } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.comment !== undefined ? { comment: input.comment } : {}),
          editedAt: new Date(),
        },
      });

      const aggregate = await reviewsRepository.recalculateVendorRatingTx(
        tx,
        existing.vendorId
      );
      await reputationService.recomputeVendorReputationTx(tx, existing.vendorId);
      const updated = (await reviewsRepository.findById(existing.id, tx))!;

      return {
        review: updated,
        vendorAggregate: aggregate,
      };
    });
  },

  async replyToReview(
    vendorOwnerId: string,
    reviewId: string,
    input: VendorReplyInput
  ) {
    const existing = await reviewsRepository.findById(reviewId);
    if (!existing) {
      throw ApiError.notFound('Review not found');
    }
    if (existing.vendor.ownerId !== vendorOwnerId) {
      throw ApiError.forbidden(
        'Only the reviewed vendor can reply to this review'
      );
    }
    if (existing.status !== ReviewStatus.PUBLISHED) {
      throw ApiError.conflict(
        `Cannot reply to a review in status ${existing.status}`
      );
    }

    await prisma.review.update({
      where: { id: existing.id },
      data: {
        vendorReply: input.reply,
        vendorRepliedAt: new Date(),
      },
    });

    const updated = await reviewsRepository.findById(existing.id);

    await notificationsService.notifyUserSafely({
      userId: existing.consumerId,
      category: NotificationCategory.REVIEW,
      type: 'REVIEW_REPLIED',
      title: `${existing.vendor.businessName} replied to your review`,
      body: input.reply,
      actionUrl: `/vendors/${existing.vendor.slug}/reviews`,
      entityType: 'Review',
      entityId: existing.id,
    });

    return updated;
  },

  async listPublicVendorReviews(
    slug: string,
    query: ListPublicVendorReviewsQuery
  ) {
    const vendor = await discoveryRepository.findEligibleVendorBySlug(slug);
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }

    const result = await reviewsRepository.listPublicByVendorId(
      vendor.id,
      query
    );

    return {
      vendor: {
        id: vendor.id,
        businessName: vendor.businessName,
        slug: vendor.slug,
      },
      summary: result.summary,
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listMyConsumerReviews(consumerId: string, query: ListMyReviewsQuery) {
    const result = await reviewsRepository.listByConsumerId(consumerId, query);
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listMyVendorReviews(vendorOwnerId: string, query: ListMyReviewsQuery) {
    const vendor = await prisma.vendor.findUnique({
      where: { ownerId: vendorOwnerId },
      select: { id: true },
    });
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found for this user');
    }

    const result = await reviewsRepository.listByVendorId(vendor.id, query);
    return {
      summary: result.summary,
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async listAdminReviews(query: ListAdminReviewsQuery) {
    const result = await reviewsRepository.listAdmin(query);
    return {
      items: result.items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async moderateReview(
    adminUserId: string,
    reviewId: string,
    input: ModerateReviewInput
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await reviewsRepository.findById(reviewId, tx);
      if (!existing) {
        throw ApiError.notFound('Review not found');
      }

      await reviewsRepository.lockVendor(tx, existing.vendorId);

      const now = new Date();
      await tx.review.update({
        where: { id: existing.id },
        data: {
          status: input.status,
          moderatedById: adminUserId,
          moderationReason: input.reason,
          moderatedAt: now,
        },
      });

      const aggregate = await reviewsRepository.recalculateVendorRatingTx(
        tx,
        existing.vendorId
      );
      await reputationService.recomputeVendorReputationTx(tx, existing.vendorId);

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'REVIEW_MODERATED',
        targetType: 'Review',
        targetId: existing.id,
        previousState: { status: existing.status },
        newState: {
          status: input.status,
          reason: input.reason,
        },
        reason: input.reason,
      });

      const updated = (await reviewsRepository.findById(existing.id, tx))!;
      return {
        review: updated,
        vendorAggregate: aggregate,
      };
    });
  },
};
