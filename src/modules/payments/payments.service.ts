import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  BookingPaymentStatus,
  BookingStatus,
  PaymentPurpose,
  PaymentTransactionStatus,
  RefundStatus,
} from '../../generated/prisma/enums.js';
import {
  paymentProviderService,
  verifyRazorpayCheckoutSignature,
} from '../../integrations/payment-provider.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { bookingsRepository } from '../bookings/bookings.repository.js';
import { refundsRepository } from '../refunds/refunds.repository.js';
import { settlementsRepository } from '../settlements/settlements.repository.js';
import { settlementsService } from '../settlements/settlements.service.js';
import { paymentsRepository } from './payments.repository.js';
import type {
  InitiateAdvancePaymentInput,
  InitiateBalancePaymentInput,
  PaymentWebhookPayload,
  VerifyRazorpayCheckoutInput,
} from './payments.validator.js';

function sanitizePayment<
  T extends {
    booking: {
      id: string;
      bookingReference: string;
      consumerId: string;
      vendor: { ownerId: string };
    };
  },
>(payment: T) {
  const { booking, ...rest } = payment;
  return {
    ...rest,
    booking: {
      id: booking.id,
      bookingReference: booking.bookingReference,
    },
  };
}

function computeAggregatePaymentStatus(
  paidAmountMinor: number,
  totalAmountMinor: number,
  refundedAmountMinor: number
): BookingPaymentStatus {
  if (refundedAmountMinor > 0) {
    return refundedAmountMinor >= paidAmountMinor
      ? BookingPaymentStatus.REFUNDED
      : BookingPaymentStatus.PARTIALLY_REFUNDED;
  }
  if (paidAmountMinor <= 0) {
    return BookingPaymentStatus.UNPAID;
  }
  if (paidAmountMinor >= totalAmountMinor) {
    return BookingPaymentStatus.FULLY_PAID;
  }
  return BookingPaymentStatus.PARTIALLY_PAID;
}

export const paymentsService = {
  async initiateAdvancePayment(
    consumerId: string,
    bookingId: string,
    input: InitiateAdvancePaymentInput,
    headerIdempotencyKey?: string
  ) {
    const provider = paymentProviderService.getActiveProvider();
    const idempotencyKey =
      headerIdempotencyKey?.trim() ||
      input.idempotencyKey ||
      `advance:${bookingId}`;

    return prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.consumerId !== consumerId) {
        throw ApiError.forbidden(
          'Only the booking consumer can initiate payments'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const booking = (await bookingsRepository.findById(bookingId, tx))!;
      const now = new Date();

      const didExpire = await bookingsRepository.expireIfDue(booking, now, tx);
      if (didExpire) {
        throw ApiError.conflict(
          'Payment deadline has expired; cannot initiate advance payment'
        );
      }

      if (booking.status !== BookingStatus.AWAITING_PAYMENT) {
        throw ApiError.conflict(
          `Booking in status ${booking.status} cannot accept advance payment`
        );
      }

      const existingByKey = await paymentsRepository.findByIdempotencyKey(
        booking.id,
        consumerId,
        idempotencyKey,
        tx
      );
      if (existingByKey) {
        return {
          payment: sanitizePayment(existingByKey),
          idempotentReplay: true,
        };
      }

      const existingAdvance =
        await paymentsRepository.findActiveOrSucceededAdvance(booking.id, tx);
      if (existingAdvance) {
        if (existingAdvance.status === PaymentTransactionStatus.SUCCEEDED) {
          throw ApiError.conflict(
            'Advance payment has already been completed for this booking'
          );
        }
        return {
          payment: sanitizePayment(existingAdvance),
          idempotentReplay: true,
        };
      }

      const paymentId = crypto.randomUUID();
      const order = await provider.createOrder({
        paymentId,
        bookingReference: booking.bookingReference,
        amountMinor: booking.requiredAdvanceMinor,
        currency: booking.currency,
      });

      const created = await tx.payment.create({
        data: {
          id: paymentId,
          bookingId: booking.id,
          consumerId,
          vendorId: booking.vendorId,
          purpose: PaymentPurpose.ADVANCE,
          provider: order.provider,
          providerOrderId: order.providerOrderId,
          idempotencyKey,
          amountMinor: booking.requiredAdvanceMinor,
          currency: booking.currency,
          status: PaymentTransactionStatus.PENDING,
          metadata: order.clientPayload as Prisma.InputJsonValue,
          attempts: {
            create: {
              provider: order.provider,
              providerOrderId: order.providerOrderId,
              status: PaymentTransactionStatus.PENDING,
              requestPayload: {
                purpose: 'ADVANCE',
                amountMinor: booking.requiredAdvanceMinor,
              },
              responsePayload: order.clientPayload as Prisma.InputJsonValue,
            },
          },
        },
        select: { id: true },
      });

      const full = (await paymentsRepository.findById(created.id, tx))!;
      return {
        payment: sanitizePayment(full),
        idempotentReplay: false,
      };
    }, { maxWait: 10000, timeout: 20000 });
  },

  async initiateBalancePayment(
    consumerId: string,
    bookingId: string,
    input: InitiateBalancePaymentInput,
    headerIdempotencyKey?: string
  ) {
    const provider = paymentProviderService.getActiveProvider();
    const idempotencyKey =
      headerIdempotencyKey?.trim() ||
      input.idempotencyKey ||
      `balance:${bookingId}:${crypto.randomUUID()}`;

    return prisma.$transaction(async (tx) => {
      const initial = await bookingsRepository.findById(bookingId, tx);
      if (!initial) {
        throw ApiError.notFound('Booking not found');
      }
      if (initial.consumerId !== consumerId) {
        throw ApiError.forbidden(
          'Only the booking consumer can initiate payments'
        );
      }

      await bookingsRepository.lockBooking(tx, bookingId);
      const booking = (await bookingsRepository.findById(bookingId, tx))!;

      if (
        booking.status !== BookingStatus.CONFIRMED &&
        booking.status !== BookingStatus.IN_PROGRESS
      ) {
        throw ApiError.conflict(
          `Booking in status ${booking.status} is not eligible for balance payment`
        );
      }

      const existingByKey = await paymentsRepository.findByIdempotencyKey(
        booking.id,
        consumerId,
        idempotencyKey,
        tx
      );
      if (existingByKey) {
        return {
          payment: sanitizePayment(existingByKey),
          idempotentReplay: true,
        };
      }

      const outstanding = Math.max(
        0,
        booking.totalAmountMinor - booking.paidAmountMinor
      );
      if (outstanding <= 0) {
        throw ApiError.conflict('Booking is already fully paid');
      }

      const retryCutoff = new Date(Date.now() - 10 * 60 * 1000);
      await tx.payment.updateMany({
        where: {
          bookingId: booking.id,
          paymentType: 'BALANCE',
          status: {
            in: [
              PaymentTransactionStatus.CREATED,
              PaymentTransactionStatus.PENDING,
            ],
          },
          createdAt: { lt: retryCutoff },
        },
        data: {
          status: PaymentTransactionStatus.FAILED,
          failedAt: new Date(),
          failureReason: 'Payment retry window (10m) expired',
        },
      });

      const pendingBalance = await paymentsRepository.sumPendingBalancePayments(
        booking.id,
        tx
      );
      const maxAllowed = outstanding - pendingBalance;
      if (maxAllowed <= 0) {
        throw ApiError.conflict(
          'A pending balance payment already covers the remaining balance'
        );
      }

      const amountMinor = input.amountMinor ?? maxAllowed;
      if (amountMinor > maxAllowed) {
        throw ApiError.badRequest(
          `Requested amount (${amountMinor}) exceeds remaining payable balance (${maxAllowed})`
        );
      }

      const paymentId = crypto.randomUUID();
      const order = await provider.createOrder({
        paymentId,
        bookingReference: booking.bookingReference,
        amountMinor,
        currency: booking.currency,
      });

      const created = await tx.payment.create({
        data: {
          id: paymentId,
          bookingId: booking.id,
          consumerId,
          vendorId: booking.vendorId,
          purpose: PaymentPurpose.BALANCE,
          provider: order.provider,
          providerOrderId: order.providerOrderId,
          idempotencyKey,
          amountMinor,
          currency: booking.currency,
          status: PaymentTransactionStatus.PENDING,
          metadata: order.clientPayload as Prisma.InputJsonValue,
          attempts: {
            create: {
              provider: order.provider,
              providerOrderId: order.providerOrderId,
              status: PaymentTransactionStatus.PENDING,
              requestPayload: {
                purpose: 'BALANCE',
                amountMinor,
              },
              responsePayload: order.clientPayload as Prisma.InputJsonValue,
            },
          },
        },
        select: { id: true },
      });

      const full = (await paymentsRepository.findById(created.id, tx))!;
      return {
        payment: sanitizePayment(full),
        idempotentReplay: false,
      };
    }, { maxWait: 10000, timeout: 20000 });
  },

  async listBookingPayments(userId: string, bookingId: string) {
    const booking = await bookingsRepository.findById(bookingId);
    if (!booking) {
      throw ApiError.notFound('Booking not found');
    }
    if (booking.consumerId !== userId && booking.vendor.ownerId !== userId) {
      throw ApiError.forbidden('You do not have access to this booking');
    }

    const payments = await paymentsRepository.findByBookingId(bookingId);
    return payments.map(sanitizePayment);
  },

  async getPaymentById(userId: string, paymentId: string) {
    const payment = await paymentsRepository.findById(paymentId);
    if (!payment) {
      throw ApiError.notFound('Payment not found');
    }
    if (
      payment.booking.consumerId !== userId &&
      payment.booking.vendor.ownerId !== userId
    ) {
      throw ApiError.forbidden('You do not have access to this payment');
    }
    return sanitizePayment(payment);
  },

  async processWebhook(params: {
    providerName: string;
    rawBody: string;
    signature: string | undefined;
    payload: PaymentWebhookPayload;
  }) {
    const adapter = paymentProviderService.getProviderByName(
      params.providerName
    );
    const signatureValid = adapter.verifyWebhookSignature(
      params.rawBody,
      params.signature
    );
    if (!signatureValid) {
      throw ApiError.unauthorized('Invalid webhook signature');
    }

    const { payload } = params;

    return prisma.$transaction(async (tx) => {
      // Event deduplication via unique (provider, eventId) inside the transaction
      // so transient failures roll back and allow provider retries.
      let webhookEventId = '';
      try {
        const evt = await tx.paymentWebhookEvent.create({
          data: {
            provider: params.providerName,
            eventId: payload.eventId,
            eventType: payload.eventType,
            providerOrderId: payload.providerOrderId,
            providerPaymentId: payload.providerPaymentId ?? null,
            signatureVerified: true,
            processed: false,
            payload: payload as unknown as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        webhookEventId = evt.id;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          return {
            deduplicated: true,
            eventId: payload.eventId,
          };
        }
        throw error;
      }

      if (
        payload.eventType === 'refund.succeeded' ||
        payload.eventType === 'refund.failed'
      ) {
        const refund = await refundsRepository.findByProviderRefundId(
          payload.providerRefundId!,
          tx
        );
        if (!refund) {
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: new Date(),
              processingNote: 'Refund record not found',
            },
          });
          throw ApiError.notFound('Refund record not found');
        }

        await bookingsRepository.lockBooking(tx, refund.bookingId);
        const booking = (await bookingsRepository.findById(
          refund.bookingId,
          tx
        ))!;
        const now = new Date();

        if (
          payload.amountMinor !== refund.amountMinor ||
          payload.currency !== refund.currency
        ) {
          await tx.paymentReconciliationRecord.create({
            data: {
              bookingId: booking.id,
              paymentId: refund.paymentId,
              provider: params.providerName,
              providerEventId: payload.eventId,
              reason: 'REFUND_AMOUNT_OR_CURRENCY_MISMATCH',
              amountMinor: payload.amountMinor,
              currency: payload.currency,
              status: 'OPEN',
            },
          });
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: now,
              processingNote: 'Refund amount/currency mismatch recorded',
            },
          });
          return {
            deduplicated: false,
            reconciled: true,
            reason: 'REFUND_AMOUNT_OR_CURRENCY_MISMATCH',
          };
        }

        if (payload.eventType === 'refund.failed') {
          if (
            refund.status === RefundStatus.PENDING ||
            refund.status === RefundStatus.PROCESSING
          ) {
            await tx.refund.update({
              where: { id: refund.id },
              data: {
                status: RefundStatus.FAILED,
                failedAt: now,
                failureReason:
                  payload.failureReason ?? 'Provider reported refund failure',
              },
            });
            await tx.refundAttempt.create({
              data: {
                refundId: refund.id,
                provider: params.providerName,
                providerRefundId: refund.providerRefundId,
                status: RefundStatus.FAILED,
                errorMessage: payload.failureReason ?? 'Refund failed',
                responsePayload: payload as unknown as Prisma.InputJsonValue,
              },
            });
          }

          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: now,
              processingNote: 'Processed refund.failed',
            },
          });
          return { deduplicated: false, status: 'REFUND_FAILED' };
        }

        if (refund.status === RefundStatus.SUCCEEDED) {
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: now,
              processingNote: 'Refund already marked SUCCEEDED',
            },
          });
          return { deduplicated: false, alreadySucceeded: true };
        }

        const payment = (await paymentsRepository.findById(
          refund.paymentId,
          tx
        ))!;
        const nextPaymentRefunded =
          payment.refundedAmountMinor + refund.amountMinor;
        const nextBookingRefunded =
          booking.refundedAmountMinor + refund.amountMinor;

        if (
          nextPaymentRefunded > payment.amountMinor ||
          nextBookingRefunded > booking.paidAmountMinor
        ) {
          await tx.paymentReconciliationRecord.create({
            data: {
              bookingId: booking.id,
              paymentId: payment.id,
              provider: params.providerName,
              providerEventId: payload.eventId,
              reason: 'REFUND_EXCEEDS_COLLECTED_FUNDS',
              amountMinor: refund.amountMinor,
              currency: refund.currency,
              status: 'OPEN',
            },
          });
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: now,
              processingNote: 'Refund exceeds collected funds',
            },
          });
          return {
            deduplicated: false,
            reconciled: true,
            reason: 'REFUND_EXCEEDS_COLLECTED_FUNDS',
          };
        }

        await tx.refund.update({
          where: { id: refund.id },
          data: {
            status: RefundStatus.SUCCEEDED,
            succeededAt: now,
          },
        });

        await tx.refundAttempt.create({
          data: {
            refundId: refund.id,
            provider: params.providerName,
            providerRefundId: refund.providerRefundId,
            status: RefundStatus.SUCCEEDED,
            responsePayload: payload as unknown as Prisma.InputJsonValue,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            refundedAmountMinor: nextPaymentRefunded,
            status:
              nextPaymentRefunded >= payment.amountMinor
                ? PaymentTransactionStatus.REFUNDED
                : PaymentTransactionStatus.PARTIALLY_REFUNDED,
          },
        });

        const nextBookingPaymentStatus = computeAggregatePaymentStatus(
          booking.paidAmountMinor,
          booking.totalAmountMinor,
          nextBookingRefunded
        );

        await tx.booking.update({
          where: { id: booking.id },
          data: {
            refundedAmountMinor: nextBookingRefunded,
            paymentStatus: nextBookingPaymentStatus,
          },
        });

        if (
          booking.status === BookingStatus.EXPIRED &&
          nextBookingRefunded >= booking.paidAmountMinor
        ) {
          await tx.paymentReconciliationRecord.updateMany({
            where: {
              bookingId: booking.id,
              status: 'REFUND_REQUIRED',
            },
            data: { status: 'RESOLVED' },
          });
        }

        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote: 'Refund verified and applied',
          },
        });

        return {
          deduplicated: false,
          status: 'REFUND_SUCCEEDED',
          bookingPaymentStatus: nextBookingPaymentStatus,
        };
      }

      if (
        payload.eventType === 'payout.succeeded' ||
        payload.eventType === 'payout.failed'
      ) {
        const settlement =
          await settlementsRepository.findSettlementByProviderPayoutId(
            payload.providerPayoutId!,
            tx
          );
        if (!settlement) {
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: new Date(),
              processingNote: 'Settlement record not found',
            },
          });
          throw ApiError.notFound('Settlement record not found');
        }

        const now = new Date();
        if (
          payload.amountMinor !== settlement.netPayoutMinor ||
          payload.currency !== settlement.currency
        ) {
          await tx.paymentWebhookEvent.update({
            where: { id: webhookEventId },
            data: {
              processed: true,
              processedAt: now,
              processingNote: 'Payout amount or currency mismatch',
            },
          });
          throw ApiError.conflict('Payout webhook amount or currency mismatch');
        }

        if (payload.eventType === 'payout.succeeded') {
          await settlementsService.completeSettlementTx(tx, {
            settlementId: settlement.id,
            providerEventPayload: payload as unknown as Record<string, unknown>,
          });
        } else {
          await settlementsService.failSettlementTx(tx, {
            settlementId: settlement.id,
            reason: payload.failureReason ?? 'Provider payout failed',
            providerEventPayload: payload as unknown as Record<string, unknown>,
          });
        }

        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote:
              payload.eventType === 'payout.succeeded'
                ? 'Payout verified and settlement completed'
                : 'Payout failed and earnings released',
          },
        });

        return {
          deduplicated: false,
          status:
            payload.eventType === 'payout.succeeded'
              ? 'PAYOUT_SUCCEEDED'
              : 'PAYOUT_FAILED',
          settlementId: settlement.id,
        };
      }

      const payment = await paymentsRepository.findByProviderOrderId(
        payload.providerOrderId!,
        tx
      );
      if (!payment) {
        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: new Date(),
            processingNote: 'Payment order not found',
          },
        });
        throw ApiError.notFound('Payment order not found');
      }

      await bookingsRepository.lockBooking(tx, payment.bookingId);
      const booking = (await bookingsRepository.findById(
        payment.bookingId,
        tx
      ))!;
      const now = new Date();

      if (
        payload.amountMinor !== payment.amountMinor ||
        payload.currency !== payment.currency
      ) {
        await tx.paymentReconciliationRecord.create({
          data: {
            bookingId: booking.id,
            paymentId: payment.id,
            provider: params.providerName,
            providerEventId: payload.eventId,
            reason: 'AMOUNT_OR_CURRENCY_MISMATCH',
            amountMinor: payload.amountMinor,
            currency: payload.currency,
            status: 'OPEN',
            metadata: {
              expectedAmountMinor: payment.amountMinor,
              expectedCurrency: payment.currency,
            },
          },
        });

        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote: 'Amount or currency mismatch recorded for reconciliation',
          },
        });

        return {
          deduplicated: false,
          reconciled: true,
          reason: 'AMOUNT_OR_CURRENCY_MISMATCH',
        };
      }

      if (payload.eventType === 'payment.failed') {
        if (
          payment.status === PaymentTransactionStatus.CREATED ||
          payment.status === PaymentTransactionStatus.PENDING
        ) {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentTransactionStatus.FAILED,
              failedAt: now,
              failureReason: payload.failureReason ?? 'Provider reported failure',
              providerPaymentId: payload.providerPaymentId ?? null,
            },
          });

          await tx.paymentAttempt.create({
            data: {
              paymentId: payment.id,
              provider: params.providerName,
              providerOrderId: payload.providerOrderId,
              status: PaymentTransactionStatus.FAILED,
              errorMessage: payload.failureReason ?? 'Payment failed',
              responsePayload: payload as unknown as Prisma.InputJsonValue,
            },
          });
        }

        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote: 'Processed payment.failed',
          },
        });

        return {
          deduplicated: false,
          status: 'FAILED',
        };
      }

      // payment.succeeded
      if (payment.status === PaymentTransactionStatus.SUCCEEDED) {
        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote: 'Payment already marked SUCCEEDED',
          },
        });
        return {
          deduplicated: false,
          alreadySucceeded: true,
        };
      }

      const providerPaymentId =
        payload.providerPaymentId ?? `dev_pay_${payload.eventId}`;

      // Check if booking has expired (or is past its payment deadline)
      await bookingsRepository.expireIfDue(booking, now, tx);
      const latestBooking = (await bookingsRepository.findById(
        booking.id,
        tx
      ))!;

      const isLateOrIneligible =
        latestBooking.status === BookingStatus.EXPIRED ||
        latestBooking.status === BookingStatus.CANCELLED ||
        latestBooking.status === BookingStatus.REJECTED;

      if (isLateOrIneligible) {
        // Record collected payment, update booking.paidAmountMinor so refunds stay bounded,
        // and route to reconciliation; NEVER confirm an expired/cancelled booking!
        const nextPaidAmount =
          latestBooking.paidAmountMinor + payment.amountMinor;
        const nextPaymentStatus = computeAggregatePaymentStatus(
          nextPaidAmount,
          latestBooking.totalAmountMinor,
          latestBooking.refundedAmountMinor
        );

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentTransactionStatus.SUCCEEDED,
            providerPaymentId,
            succeededAt: now,
          },
        });

        await tx.booking.update({
          where: { id: latestBooking.id },
          data: {
            paidAmountMinor: nextPaidAmount,
            paymentStatus: nextPaymentStatus,
          },
        });

        await tx.paymentAttempt.create({
          data: {
            paymentId: payment.id,
            provider: params.providerName,
            providerOrderId: payload.providerOrderId,
            status: PaymentTransactionStatus.SUCCEEDED,
            responsePayload: payload as unknown as Prisma.InputJsonValue,
          },
        });

        await tx.paymentReconciliationRecord.create({
          data: {
            bookingId: latestBooking.id,
            paymentId: payment.id,
            provider: params.providerName,
            providerEventId: payload.eventId,
            reason: 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY',
            amountMinor: payload.amountMinor,
            currency: payload.currency,
            status: 'REFUND_REQUIRED',
            metadata: {
              bookingStatus: latestBooking.status,
            },
          },
        });

        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote:
              'Late payment routed to reconciliation (booking not confirmed)',
          },
        });

        return {
          deduplicated: false,
          reconciled: true,
          reason: 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY',
        };
      }

      if (
        payment.purpose === PaymentPurpose.ADVANCE &&
        latestBooking.status !== BookingStatus.AWAITING_PAYMENT
      ) {
        throw ApiError.conflict(
          `Cannot apply advance payment to booking in status ${latestBooking.status}`
        );
      }

      if (
        payment.purpose === PaymentPurpose.BALANCE &&
        latestBooking.status !== BookingStatus.CONFIRMED &&
        latestBooking.status !== BookingStatus.IN_PROGRESS
      ) {
        throw ApiError.conflict(
          `Cannot apply balance payment to booking in status ${latestBooking.status}`
        );
      }

      const nextPaidAmount = latestBooking.paidAmountMinor + payment.amountMinor;
      if (nextPaidAmount > latestBooking.totalAmountMinor) {
        await tx.paymentReconciliationRecord.create({
          data: {
            bookingId: latestBooking.id,
            paymentId: payment.id,
            provider: params.providerName,
            providerEventId: payload.eventId,
            reason: 'OVERPAYMENT_DETECTED',
            amountMinor: payload.amountMinor,
            currency: payload.currency,
            status: 'REFUND_REQUIRED',
          },
        });
        await tx.paymentWebhookEvent.update({
          where: { id: webhookEventId },
          data: {
            processed: true,
            processedAt: now,
            processingNote: 'Overpayment routed to reconciliation',
          },
        });
        return {
          deduplicated: false,
          reconciled: true,
          reason: 'OVERPAYMENT_DETECTED',
        };
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentTransactionStatus.SUCCEEDED,
          providerPaymentId,
          succeededAt: now,
        },
      });

      await tx.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          provider: params.providerName,
          providerOrderId: payload.providerOrderId,
          status: PaymentTransactionStatus.SUCCEEDED,
          responsePayload: payload as unknown as Prisma.InputJsonValue,
        },
      });

      const nextPaymentStatus = computeAggregatePaymentStatus(
        nextPaidAmount,
        latestBooking.totalAmountMinor,
        latestBooking.refundedAmountMinor
      );

      const shouldConfirmBooking =
        payment.purpose === PaymentPurpose.ADVANCE &&
        latestBooking.status === BookingStatus.AWAITING_PAYMENT;

      await tx.booking.update({
        where: { id: latestBooking.id },
        data: {
          paidAmountMinor: nextPaidAmount,
          paymentStatus: nextPaymentStatus,
          ...(shouldConfirmBooking
            ? {
                status: BookingStatus.CONFIRMED,
                confirmedAt: now,
              }
            : {}),
        },
      });

      if (shouldConfirmBooking) {
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: latestBooking.id,
            fromStatus: BookingStatus.AWAITING_PAYMENT,
            toStatus: BookingStatus.CONFIRMED,
            changedById: null,
            reason: 'Initial advance payment verified by provider webhook',
            metadata: {
              paymentId: payment.id,
              providerOrderId: payment.providerOrderId,
            },
          },
        });
      }

      await tx.paymentWebhookEvent.update({
        where: { id: webhookEventId },
        data: {
          processed: true,
          processedAt: now,
          processingNote: shouldConfirmBooking
            ? 'Advance verified and booking confirmed'
            : 'Balance payment verified',
        },
      });

      return {
        deduplicated: false,
        status: 'SUCCEEDED',
        bookingConfirmed: shouldConfirmBooking,
        bookingPaymentStatus: nextPaymentStatus,
      };
    });
  },

  async verifyRazorpayCheckout(
    consumerId: string,
    input: VerifyRazorpayCheckoutInput
  ) {
    const valid = verifyRazorpayCheckoutSignature({
      orderId: input.razorpayOrderId,
      paymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature,
    });
    if (!valid) {
      throw ApiError.unauthorized('Invalid Razorpay payment signature');
    }

    return prisma.$transaction(async (tx) => {
      const payment = await paymentsRepository.findByProviderOrderId(
        input.razorpayOrderId,
        tx
      );
      if (!payment) {
        throw ApiError.notFound('Payment order not found');
      }
      if (payment.consumerId !== consumerId) {
        throw ApiError.forbidden('You do not have access to this payment');
      }
      if (payment.provider !== 'razorpay') {
        throw ApiError.badRequest('Payment order is not a Razorpay transaction');
      }

      await bookingsRepository.lockBooking(tx, payment.bookingId);
      const booking = (await bookingsRepository.findById(
        payment.bookingId,
        tx
      ))!;
      const now = new Date();

      if (payment.status === PaymentTransactionStatus.SUCCEEDED) {
        return {
          alreadySucceeded: true,
          status: 'SUCCEEDED',
          bookingConfirmed: false,
          bookingPaymentStatus: booking.paymentStatus,
        };
      }

      await bookingsRepository.expireIfDue(booking, now, tx);
      const latestBooking = (await bookingsRepository.findById(
        booking.id,
        tx
      ))!;

      const isLateOrIneligible =
        latestBooking.status === BookingStatus.EXPIRED ||
        latestBooking.status === BookingStatus.CANCELLED ||
        latestBooking.status === BookingStatus.REJECTED;

      if (isLateOrIneligible) {
        const nextPaidAmount =
          latestBooking.paidAmountMinor + payment.amountMinor;
        const nextPaymentStatus = computeAggregatePaymentStatus(
          nextPaidAmount,
          latestBooking.totalAmountMinor,
          latestBooking.refundedAmountMinor
        );

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentTransactionStatus.SUCCEEDED,
            providerPaymentId: input.razorpayPaymentId,
            succeededAt: now,
          },
        });

        await tx.booking.update({
          where: { id: latestBooking.id },
          data: {
            paidAmountMinor: nextPaidAmount,
            paymentStatus: nextPaymentStatus,
          },
        });

        await tx.paymentReconciliationRecord.create({
          data: {
            bookingId: latestBooking.id,
            paymentId: payment.id,
            provider: 'razorpay',
            providerEventId: `checkout:${input.razorpayPaymentId}`,
            reason: 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY',
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            status: 'REFUND_REQUIRED',
            metadata: { bookingStatus: latestBooking.status },
          },
        });

        return {
          alreadySucceeded: false,
          reconciled: true,
          reason: 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY',
        };
      }

      const nextPaidAmount = latestBooking.paidAmountMinor + payment.amountMinor;
      const nextPaymentStatus = computeAggregatePaymentStatus(
        nextPaidAmount,
        latestBooking.totalAmountMinor,
        latestBooking.refundedAmountMinor
      );
      const shouldConfirmBooking =
        payment.purpose === PaymentPurpose.ADVANCE &&
        latestBooking.status === BookingStatus.AWAITING_PAYMENT;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentTransactionStatus.SUCCEEDED,
          providerPaymentId: input.razorpayPaymentId,
          succeededAt: now,
        },
      });

      await tx.paymentAttempt.create({
        data: {
          paymentId: payment.id,
          provider: 'razorpay',
          providerOrderId: input.razorpayOrderId,
          status: PaymentTransactionStatus.SUCCEEDED,
          responsePayload: {
            razorpayOrderId: input.razorpayOrderId,
            razorpayPaymentId: input.razorpayPaymentId,
          },
        },
      });

      await tx.booking.update({
        where: { id: latestBooking.id },
        data: {
          paidAmountMinor: nextPaidAmount,
          paymentStatus: nextPaymentStatus,
          ...(shouldConfirmBooking
            ? {
                status: BookingStatus.CONFIRMED,
                confirmedAt: now,
              }
            : {}),
        },
      });

      if (shouldConfirmBooking) {
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: latestBooking.id,
            fromStatus: BookingStatus.AWAITING_PAYMENT,
            toStatus: BookingStatus.CONFIRMED,
            changedById: consumerId,
            reason: 'Initial advance payment verified via Razorpay Checkout',
            metadata: {
              paymentId: payment.id,
              providerOrderId: input.razorpayOrderId,
              providerPaymentId: input.razorpayPaymentId,
            },
          },
        });
      }

      return {
        alreadySucceeded: false,
        status: 'SUCCEEDED',
        bookingConfirmed: shouldConfirmBooking,
        bookingPaymentStatus: nextPaymentStatus,
      };
    });
  },
};
