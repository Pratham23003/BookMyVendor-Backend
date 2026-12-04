-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING_APPROVAL', 'AWAITING_PAYMENT', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BookingPaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'FULLY_PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "commissionRateBps" INTEGER NOT NULL DEFAULT 1000,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking" (
    "id" TEXT NOT NULL,
    "bookingReference" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "quotationSnapshot" JSONB NOT NULL,
    "serviceStartAt" TIMESTAMP(3) NOT NULL,
    "serviceEndAt" TIMESTAMP(3),
    "eventLocation" TEXT NOT NULL,
    "eventCity" TEXT NOT NULL,
    "eventState" TEXT NOT NULL,
    "totalAmountMinor" INTEGER NOT NULL,
    "requiredAdvanceMinor" INTEGER NOT NULL,
    "remainingBalanceMinor" INTEGER NOT NULL,
    "paidAmountMinor" INTEGER NOT NULL DEFAULT 0,
    "refundedAmountMinor" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "commissionRateBps" INTEGER NOT NULL DEFAULT 1000,
    "cancellationPolicy" "CancellationPolicyType" NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "paymentStatus" "BookingPaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "vendorApprovalDeadlineAt" TIMESTAMP(3) NOT NULL,
    "paymentDeadlineAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "cancellationReason" TEXT,
    "cancelledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_history" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "fromStatus" "BookingStatus",
    "toStatus" "BookingStatus" NOT NULL,
    "changedById" TEXT,
    "reason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_key" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "finalized" BOOLEAN NOT NULL DEFAULT false,
    "responseStatus" INTEGER,
    "responseBody" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_key_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "initiatedById" TEXT NOT NULL,
    "initiatorRole" TEXT NOT NULL,
    "reason" TEXT,
    "policySnapshot" "CancellationPolicyType" NOT NULL,
    "refundPercentage" INTEGER NOT NULL,
    "refundableAmountMinor" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cancellation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "booking_bookingReference_key" ON "booking"("bookingReference");

-- CreateIndex
CREATE UNIQUE INDEX "booking_quotationId_key" ON "booking"("quotationId");

-- CreateIndex
CREATE INDEX "booking_consumerId_status_createdAt_idx" ON "booking"("consumerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "booking_vendorId_status_createdAt_idx" ON "booking"("vendorId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "booking_status_vendorApprovalDeadlineAt_idx" ON "booking"("status", "vendorApprovalDeadlineAt");

-- CreateIndex
CREATE INDEX "booking_status_paymentDeadlineAt_idx" ON "booking"("status", "paymentDeadlineAt");

-- CreateIndex
CREATE INDEX "booking_status_history_bookingId_createdAt_idx" ON "booking_status_history"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "idempotency_key_bookingId_idx" ON "idempotency_key"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_key_scope_userId_key_key" ON "idempotency_key"("scope", "userId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "cancellation_bookingId_key" ON "cancellation"("bookingId");

-- CreateIndex
CREATE INDEX "cancellation_initiatedById_idx" ON "cancellation"("initiatedById");

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "enquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_key" ADD CONSTRAINT "idempotency_key_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_key" ADD CONSTRAINT "idempotency_key_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Financial integrity checks for bookings, settings, and cancellations
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_commission_bps_check" CHECK ("commissionRateBps" >= 0 AND "commissionRateBps" <= 10000);
ALTER TABLE "booking" ADD CONSTRAINT "booking_total_positive_check" CHECK ("totalAmountMinor" > 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_advance_bounds_check" CHECK ("requiredAdvanceMinor" > 0 AND "requiredAdvanceMinor" <= "totalAmountMinor");
ALTER TABLE "booking" ADD CONSTRAINT "booking_paid_non_negative_check" CHECK ("paidAmountMinor" >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_refund_bounds_check" CHECK ("refundedAmountMinor" >= 0 AND "refundedAmountMinor" <= "paidAmountMinor");
ALTER TABLE "booking" ADD CONSTRAINT "booking_commission_bps_check" CHECK ("commissionRateBps" >= 0 AND "commissionRateBps" <= 10000);
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_refund_pct_check" CHECK ("refundPercentage" >= 0 AND "refundPercentage" <= 100);
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_refundable_non_negative_check" CHECK ("refundableAmountMinor" >= 0);
