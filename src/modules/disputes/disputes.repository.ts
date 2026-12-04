import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AppealStatus,
  DisputeStatus,
  ReportStatus,
} from '../../generated/prisma/enums.js';
import type {
  ListAppealsQuery,
  ListDisputesQuery,
  ListReportsQuery,
} from './disputes.validator.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

const disputeInclude = {
  booking: {
    select: {
      id: true,
      bookingReference: true,
      status: true,
      consumerId: true,
      vendorId: true,
      totalAmountMinor: true,
      paidAmountMinor: true,
      refundedAmountMinor: true,
      currency: true,
      vendor: {
        select: {
          id: true,
          ownerId: true,
          businessName: true,
          slug: true,
        },
      },
    },
  },
  openedBy: {
    select: { id: true, name: true },
  },
  respondent: {
    select: { id: true, name: true },
  },
  resolvedBy: {
    select: { id: true, name: true },
  },
  evidences: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      submittedBy: {
        select: { id: true, name: true },
      },
    },
  },
} satisfies Prisma.DisputeInclude;

const appealInclude = {
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
      operationalStatus: true,
    },
  },
  appellant: {
    select: { id: true, name: true },
  },
  penalty: true,
  reviewedBy: {
    select: { id: true, name: true },
  },
} satisfies Prisma.EnforcementAppealInclude;

export const disputesRepository = {
  async lockBooking(tx: Prisma.TransactionClient, bookingId: string) {
    await tx.$queryRaw`SELECT id FROM "booking" WHERE id = ${bookingId} FOR UPDATE`;
  },

  async findReportById(reportId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.contentReport.findUnique({
      where: { id: reportId },
      include: {
        reporter: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
    });
  },

  async listReports(
    filter: ListReportsQuery & { reporterId?: string },
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.ContentReportWhereInput = {
      ...(filter.reporterId ? { reporterId: filter.reporterId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
    };
    const skip = (filter.page - 1) * filter.limit;

    const [items, total] = await Promise.all([
      client.contentReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: filter.limit,
        include: {
          reporter: { select: { id: true, name: true } },
          reviewedBy: { select: { id: true, name: true } },
        },
      }),
      client.contentReport.count({ where }),
    ]);

    return { items, total };
  },

  async findActiveDisputesForBooking(bookingId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.dispute.findMany({
      where: {
        bookingId,
        status: {
          in: [
            DisputeStatus.OPEN,
            DisputeStatus.UNDER_REVIEW,
            DisputeStatus.AWAITING_EVIDENCE,
          ],
        },
      },
    });
  },

  async findActiveDisputedBookingIds(bookingIds: string[], tx?: DbClient) {
    if (bookingIds.length === 0) {
      return [];
    }
    const client = tx ?? prisma;
    const rows = await client.dispute.findMany({
      where: {
        bookingId: { in: bookingIds },
        status: {
          in: [
            DisputeStatus.OPEN,
            DisputeStatus.UNDER_REVIEW,
            DisputeStatus.AWAITING_EVIDENCE,
          ],
        },
      },
      select: { bookingId: true },
    });
    return Array.from(new Set(rows.map((r) => r.bookingId)));
  },

  async findDisputeById(disputeId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.dispute.findUnique({
      where: { id: disputeId },
      include: disputeInclude,
    });
  },

  async listDisputes(
    filter: ListDisputesQuery & { participantUserId?: string },
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.DisputeWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.bookingId ? { bookingId: filter.bookingId } : {}),
      ...(filter.participantUserId
        ? {
            OR: [
              { openedById: filter.participantUserId },
              { respondentId: filter.participantUserId },
            ],
          }
        : {}),
    };
    const skip = (filter.page - 1) * filter.limit;

    const [items, total] = await Promise.all([
      client.dispute.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: filter.limit,
        include: disputeInclude,
      }),
      client.dispute.count({ where }),
    ]);

    return { items, total };
  },

  async findAppealById(appealId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.enforcementAppeal.findUnique({
      where: { id: appealId },
      include: appealInclude,
    });
  },

  async listAppeals(filter: ListAppealsQuery, tx?: DbClient) {
    const client = tx ?? prisma;
    const where: Prisma.EnforcementAppealWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.vendorId ? { vendorId: filter.vendorId } : {}),
    };
    const skip = (filter.page - 1) * filter.limit;

    const [items, total] = await Promise.all([
      client.enforcementAppeal.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: filter.limit,
        include: appealInclude,
      }),
      client.enforcementAppeal.count({ where }),
    ]);

    return { items, total };
  },
};
