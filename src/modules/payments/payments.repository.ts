import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  PaymentPurpose,
  PaymentTransactionStatus,
} from '../../generated/prisma/enums.js';

export const paymentDetailSelect = {
  id: true,
  bookingId: true,
  consumerId: true,
  vendorId: true,
  purpose: true,
  provider: true,
  providerOrderId: true,
  providerPaymentId: true,
  idempotencyKey: true,
  amountMinor: true,
  refundedAmountMinor: true,
  currency: true,
  status: true,
  failureReason: true,
  succeededAt: true,
  failedAt: true,
  cancelledAt: true,
  metadata: true,
  createdAt: true,
  updatedAt: true,
  attempts: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      provider: true,
      providerOrderId: true,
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
        select: {
          ownerId: true,
        },
      },
    },
  },
} satisfies Prisma.PaymentSelect;

export const paymentsRepository = {
  async findById(
    paymentId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.payment.findUnique({
      where: { id: paymentId },
      select: paymentDetailSelect,
    });
  },

  async findByProviderOrderId(
    providerOrderId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.payment.findUnique({
      where: { providerOrderId },
      select: paymentDetailSelect,
    });
  },

  async findByIdempotencyKey(
    bookingId: string,
    consumerId: string,
    idempotencyKey: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.payment.findUnique({
      where: {
        bookingId_consumerId_idempotencyKey: {
          bookingId,
          consumerId,
          idempotencyKey,
        },
      },
      select: paymentDetailSelect,
    });
  },

  async findByBookingId(bookingId: string) {
    return prisma.payment.findMany({
      where: { bookingId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: paymentDetailSelect,
    });
  },

  async findActiveOrSucceededAdvance(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.payment.findFirst({
      where: {
        bookingId,
        purpose: PaymentPurpose.ADVANCE,
        status: {
          in: [
            PaymentTransactionStatus.CREATED,
            PaymentTransactionStatus.PENDING,
            PaymentTransactionStatus.SUCCEEDED,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      select: paymentDetailSelect,
    });
  },

  async sumPendingBalancePayments(
    bookingId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<number> {
    const agg = await db.payment.aggregate({
      where: {
        bookingId,
        purpose: PaymentPurpose.BALANCE,
        status: {
          in: [
            PaymentTransactionStatus.CREATED,
            PaymentTransactionStatus.PENDING,
          ],
        },
      },
      _sum: { amountMinor: true },
    });
    return agg._sum.amountMinor ?? 0;
  },
};
