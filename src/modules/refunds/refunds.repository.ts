import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  PaymentTransactionStatus,
  RefundStatus,
} from '../../generated/prisma/enums.js';

export const refundDetailSelect = {
  id: true,
  bookingId: true,
  cancellationId: true,
  paymentId: true,
  initiatedById: true,
  provider: true,
  providerRefundId: true,
  idempotencyKey: true,
  amountMinor: true,
  currency: true,
  status: true,
  reason: true,
  failureReason: true,
  succeededAt: true,
  failedAt: true,
  createdAt: true,
  updatedAt: true,
  attempts: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      provider: true,
      providerRefundId: true,
      status: true,
      errorMessage: true,
      createdAt: true,
    },
  },
  booking: {
    select: {
      id: true,
      bookingReference: true,
      consumerId: true,
      vendor: {
        select: { ownerId: true },
      },
    },
  },
} satisfies Prisma.RefundSelect;

export const refundsRepository = {
  async findById(
    refundId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.refund.findUnique({
      where: { id: refundId },
      select: refundDetailSelect,
    });
  },

  async findByProviderRefundId(
    providerRefundId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.refund.findUnique({
      where: { providerRefundId },
      select: refundDetailSelect,
    });
  },

  async findByBookingId(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.refund.findMany({
      where: { bookingId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: refundDetailSelect,
    });
  },

  async findActiveOrSucceededRefundsForBooking(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.refund.findMany({
      where: {
        bookingId,
        status: {
          in: [
            RefundStatus.PENDING,
            RefundStatus.PROCESSING,
            RefundStatus.SUCCEEDED,
          ],
        },
      },
      select: {
        id: true,
        paymentId: true,
        amountMinor: true,
        status: true,
      },
    });
  },

  async findRefundablePaymentsForBooking(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.payment.findMany({
      where: {
        bookingId,
        status: {
          in: [
            PaymentTransactionStatus.SUCCEEDED,
            PaymentTransactionStatus.PARTIALLY_REFUNDED,
          ],
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        provider: true,
        providerPaymentId: true,
        amountMinor: true,
        refundedAmountMinor: true,
        currency: true,
      },
    });
  },
};
