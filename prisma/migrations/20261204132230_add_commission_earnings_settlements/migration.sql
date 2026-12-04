-- CreateEnum
CREATE TYPE "VendorEarningStatus" AS ENUM ('PENDING', 'AVAILABLE', 'PROCESSING', 'SETTLED', 'REVERSED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "vendor_earning" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "settlementId" TEXT,
    "grossAmountMinor" INTEGER NOT NULL,
    "commissionRateBps" INTEGER NOT NULL,
    "commissionAmountMinor" INTEGER NOT NULL,
    "netAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "VendorEarningStatus" NOT NULL DEFAULT 'AVAILABLE',
    "sourceEvent" TEXT NOT NULL,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_earning_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement" (
    "id" TEXT NOT NULL,
    "settlementReference" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "initiatedById" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "grossAmountMinor" INTEGER NOT NULL,
    "commissionAmountMinor" INTEGER NOT NULL,
    "netPayoutMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
    "payoutProvider" TEXT NOT NULL DEFAULT 'dev-test',
    "providerPayoutId" TEXT,
    "payoutMethodSnapshot" JSONB,
    "notes" TEXT,
    "failureReason" TEXT,
    "processedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_attempt" (
    "id" TEXT NOT NULL,
    "settlementId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerPayoutId" TEXT,
    "status" "SettlementStatus" NOT NULL,
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendor_earning_bookingId_key" ON "vendor_earning"("bookingId");

-- CreateIndex
CREATE INDEX "vendor_earning_vendorId_status_earnedAt_idx" ON "vendor_earning"("vendorId", "status", "earnedAt");

-- CreateIndex
CREATE INDEX "vendor_earning_settlementId_idx" ON "vendor_earning"("settlementId");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_settlementReference_key" ON "settlement"("settlementReference");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_providerPayoutId_key" ON "settlement"("providerPayoutId");

-- CreateIndex
CREATE INDEX "settlement_vendorId_status_createdAt_idx" ON "settlement"("vendorId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "settlement_status_createdAt_idx" ON "settlement"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_vendorId_idempotencyKey_key" ON "settlement"("vendorId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "settlement_attempt_settlementId_createdAt_idx" ON "settlement_attempt"("settlementId", "createdAt");

-- AddForeignKey
ALTER TABLE "vendor_earning" ADD CONSTRAINT "vendor_earning_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_earning" ADD CONSTRAINT "vendor_earning_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_earning" ADD CONSTRAINT "vendor_earning_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "settlement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_initiatedById_fkey" FOREIGN KEY ("initiatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_attempt" ADD CONSTRAINT "settlement_attempt_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "settlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
