-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "refund" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "cancellationId" TEXT,
    "paymentId" TEXT NOT NULL,
    "initiatedById" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRefundId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "failureReason" TEXT,
    "succeededAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_attempt" (
    "id" TEXT NOT NULL,
    "refundId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRefundId" TEXT,
    "status" "RefundStatus" NOT NULL,
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refund_providerRefundId_key" ON "refund"("providerRefundId");

-- CreateIndex
CREATE INDEX "refund_bookingId_status_idx" ON "refund"("bookingId", "status");

-- CreateIndex
CREATE INDEX "refund_cancellationId_idx" ON "refund"("cancellationId");

-- CreateIndex
CREATE UNIQUE INDEX "refund_paymentId_idempotencyKey_key" ON "refund"("paymentId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "refund_attempt_refundId_createdAt_idx" ON "refund_attempt"("refundId", "createdAt");

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_cancellationId_fkey" FOREIGN KEY ("cancellationId") REFERENCES "cancellation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_attempt" ADD CONSTRAINT "refund_attempt_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "refund"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "refund" ADD CONSTRAINT "refund_amount_positive_check" CHECK ("amountMinor" > 0);
