import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ReviewStatus } from '../../generated/prisma/enums.js';
import { computeRatingSummary } from './reviews.utils.js';
import type {
  ListAdminReviewsQuery,
  ListMyReviewsQuery,
  ListPublicVendorReviewsQuery,
} from './reviews.validator.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

const publicReviewSelect = {
  id: true,
  bookingId: true,
  vendorId: true,
  rating: true,
  title: true,
  comment: true,
  status: true,
  vendorReply: true,
  vendorRepliedAt: true,
  editedAt: true,
  createdAt: true,
  consumer: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
} satisfies Prisma.ReviewSelect;

const reviewWithBookingInclude = {
  consumer: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
    },
  },
  booking: {
    select: {
      id: true,
      bookingReference: true,
      serviceStartAt: true,
      completedAt: true,
    },
  },
} satisfies Prisma.ReviewInclude;

export const reviewsRepository = {
  async lockVendor(tx: Prisma.TransactionClient, vendorId: string) {
    await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendorId} FOR UPDATE`;
  },

  async findById(reviewId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.review.findUnique({
      where: { id: reviewId },
      include: reviewWithBookingInclude,
    });
  },

  async findByBookingId(bookingId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.review.findUnique({
      where: { bookingId },
      include: reviewWithBookingInclude,
    });
  },

  async recalculateVendorRatingTx(
    tx: Prisma.TransactionClient,
    vendorId: string
  ) {
    const agg = await tx.review.aggregate({
      where: {
        vendorId,
        status: ReviewStatus.PUBLISHED,
      },
      _avg: {
        rating: true,
      },
      _count: {
        _all: true,
      },
    });

    const reviewCount = agg._count._all;
    const rawAvg = agg._avg.rating ?? 0;
    const averageRating =
      reviewCount === 0 ? 0 : Math.round(rawAvg * 100) / 100;

    await tx.vendor.update({
      where: { id: vendorId },
      data: {
        averageRating,
        reviewCount,
      },
    });

    return {
      averageRating,
      reviewCount,
    };
  },

  async listPublicByVendorId(
    vendorId: string,
    query: ListPublicVendorReviewsQuery,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.ReviewWhereInput = {
      vendorId,
      status: ReviewStatus.PUBLISHED,
      ...(query.rating !== undefined ? { rating: query.rating } : {}),
    };

    const orderBy: Prisma.ReviewOrderByWithRelationInput[] =
      query.sort === 'highest'
        ? [{ rating: 'desc' }, { createdAt: 'desc' }]
        : query.sort === 'lowest'
          ? [{ rating: 'asc' }, { createdAt: 'desc' }]
          : [{ createdAt: 'desc' }];

    const skip = (query.page - 1) * query.limit;

    const [items, total, allPublishedRatings] = await Promise.all([
      client.review.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
        select: publicReviewSelect,
      }),
      client.review.count({ where }),
      client.review.findMany({
        where: {
          vendorId,
          status: ReviewStatus.PUBLISHED,
        },
        select: { rating: true },
      }),
    ]);

    const summary = computeRatingSummary(
      allPublishedRatings.map((r) => r.rating)
    );

    return {
      items,
      total,
      summary,
    };
  },

  async listByConsumerId(
    consumerId: string,
    query: ListMyReviewsQuery,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.ReviewWhereInput = {
      consumerId,
      status: { not: ReviewStatus.REMOVED },
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      client.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: reviewWithBookingInclude,
      }),
      client.review.count({ where }),
    ]);

    return { items, total };
  },

  async listByVendorId(
    vendorId: string,
    query: ListMyReviewsQuery,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.ReviewWhereInput = {
      vendorId,
      status: { not: ReviewStatus.REMOVED },
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total, allPublishedRatings] = await Promise.all([
      client.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: reviewWithBookingInclude,
      }),
      client.review.count({ where }),
      client.review.findMany({
        where: { vendorId, status: ReviewStatus.PUBLISHED },
        select: { rating: true },
      }),
    ]);

    return {
      items,
      total,
      summary: computeRatingSummary(allPublishedRatings.map((r) => r.rating)),
    };
  },

  async listAdmin(query: ListAdminReviewsQuery, tx?: DbClient) {
    const client = tx ?? prisma;
    const where: Prisma.ReviewWhereInput = {
      ...(query.vendorId ? { vendorId: query.vendorId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.rating !== undefined ? { rating: query.rating } : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      client.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: reviewWithBookingInclude,
      }),
      client.review.count({ where }),
    ]);

    return { items, total };
  },
};
