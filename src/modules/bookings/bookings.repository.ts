import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  BookingStatus,
  VendorPenaltyType,
} from '../../generated/prisma/enums.js';
import { buildActivePenaltyWhere } from '../discovery/discovery.repository.js';

const BOOKING_APPROVAL_BLOCKING_PENALTIES: VendorPenaltyType[] = [
  VendorPenaltyType.PERMANENT_BAN,
  VendorPenaltyType.SUSPENSION,
  VendorPenaltyType.BOOKING_RESTRICTION,
];

export const bookingDetailSelect = {
  id: true,
  bookingReference: true,
  enquiryId: true,
  quotationId: true,
  consumerId: true,
  vendorId: true,
  quotationSnapshot: true,
  serviceStartAt: true,
  serviceEndAt: true,
  eventLocation: true,
  eventCity: true,
  eventState: true,
  totalAmountMinor: true,
  requiredAdvanceMinor: true,
  remainingBalanceMinor: true,
  paidAmountMinor: true,
  refundedAmountMinor: true,
  currency: true,
  commissionRateBps: true,
  cancellationPolicy: true,
  status: true,
  paymentStatus: true,
  vendorApprovalDeadlineAt: true,
  paymentDeadlineAt: true,
  approvedAt: true,
  rejectedAt: true,
  confirmedAt: true,
  deliveredAt: true,
  completedAt: true,
  cancelledAt: true,
  expiredAt: true,
  rejectionReason: true,
  cancellationReason: true,
  cancelledById: true,
  createdAt: true,
  updatedAt: true,
  consumer: {
    select: {
      id: true,
      name: true,
    },
  },
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
      city: true,
      state: true,
      logoUrl: true,
      operationalStatus: true,
      owner: {
        select: {
          status: true,
        },
      },
      penalties: {
        where: {
          ...buildActivePenaltyWhere(),
          penaltyType: { in: BOOKING_APPROVAL_BLOCKING_PENALTIES },
        },
        select: { id: true, penaltyType: true },
      },
    },
  },
  cancellation: {
    select: {
      id: true,
      initiatedById: true,
      initiatorRole: true,
      reason: true,
      policySnapshot: true,
      refundPercentage: true,
      refundableAmountMinor: true,
      createdAt: true,
    },
  },
} satisfies Prisma.BookingSelect;

export const bookingsRepository = {
  async lockBooking(tx: Prisma.TransactionClient, bookingId: string) {
    await tx.$executeRaw`SELECT id FROM "booking" WHERE id = ${bookingId} FOR UPDATE`;
  },

  async findById(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.booking.findUnique({
      where: { id: bookingId },
      select: bookingDetailSelect,
    });
  },

  async findHistory(bookingId: string) {
    return prisma.bookingStatusHistory.findMany({
      where: { bookingId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        fromStatus: true,
        toStatus: true,
        changedById: true,
        reason: true,
        metadata: true,
        createdAt: true,
      },
    });
  },

  async listByConsumer(
    consumerId: string,
    options: { status?: BookingStatus; skip: number; take: number }
  ) {
    const where: Prisma.BookingWhereInput = {
      consumerId,
      ...(options.status ? { status: options.status } : {}),
    };
    const [totalItems, items] = await prisma.$transaction([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
        select: bookingDetailSelect,
      }),
    ]);
    return { totalItems, items };
  },

  async listByVendor(
    vendorId: string,
    options: { status?: BookingStatus; skip: number; take: number }
  ) {
    const where: Prisma.BookingWhereInput = {
      vendorId,
      ...(options.status ? { status: options.status } : {}),
    };
    const [totalItems, items] = await prisma.$transaction([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
        select: bookingDetailSelect,
      }),
    ]);
    return { totalItems, items };
  },

  async expireIfDue(
    booking: {
      id: string;
      status: BookingStatus;
      vendorApprovalDeadlineAt: Date;
      paymentDeadlineAt: Date | null;
    },
    now: Date = new Date(),
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<boolean> {
    if (
      booking.status === BookingStatus.PENDING_APPROVAL &&
      booking.vendorApprovalDeadlineAt.getTime() <= now.getTime()
    ) {
      const res = await db.booking.updateMany({
        where: {
          id: booking.id,
          status: BookingStatus.PENDING_APPROVAL,
          vendorApprovalDeadlineAt: { lte: now },
        },
        data: {
          status: BookingStatus.EXPIRED,
          expiredAt: now,
        },
      });
      if (res.count > 0) {
        await db.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: BookingStatus.PENDING_APPROVAL,
            toStatus: BookingStatus.EXPIRED,
            changedById: null,
            reason: 'Vendor approval deadline (24h) expired',
          },
        });
        return true;
      }
    }

    if (
      booking.status === BookingStatus.AWAITING_PAYMENT &&
      booking.paymentDeadlineAt &&
      booking.paymentDeadlineAt.getTime() <= now.getTime()
    ) {
      const res = await db.booking.updateMany({
        where: {
          id: booking.id,
          status: BookingStatus.AWAITING_PAYMENT,
          paymentDeadlineAt: { lte: now },
        },
        data: {
          status: BookingStatus.EXPIRED,
          expiredAt: now,
        },
      });
      if (res.count > 0) {
        await db.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: BookingStatus.AWAITING_PAYMENT,
            toStatus: BookingStatus.EXPIRED,
            changedById: null,
            reason: 'Initial payment deadline (30m) expired',
          },
        });
        return true;
      }
    }

    return false;
  },

  async expireDueBookingsBatch(now: Date = new Date()): Promise<number> {
    const dueBookings = await prisma.booking.findMany({
      where: {
        OR: [
          {
            status: BookingStatus.PENDING_APPROVAL,
            vendorApprovalDeadlineAt: { lte: now },
          },
          {
            status: BookingStatus.AWAITING_PAYMENT,
            paymentDeadlineAt: { lte: now },
          },
        ],
      },
      select: {
        id: true,
        status: true,
        vendorApprovalDeadlineAt: true,
        paymentDeadlineAt: true,
      },
      take: 100,
    });

    let expiredCount = 0;
    for (const booking of dueBookings) {
      const didExpire = await prisma.$transaction((tx) =>
        this.expireIfDue(booking, now, tx)
      );
      if (didExpire) {
        expiredCount += 1;
      }
    }
    return expiredCount;
  },
};
