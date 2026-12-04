-- CreateEnum
CREATE TYPE "CancellationPolicyType" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'WITHDRAWN', 'SUPERSEDED');

-- CreateTable
CREATE TABLE "quotation" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "serviceId" TEXT,
    "parentQuotationId" TEXT,
    "rootQuotationId" TEXT,
    "revisionNumber" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "serviceRequirements" TEXT NOT NULL,
    "eventStartAt" TIMESTAMP(3) NOT NULL,
    "eventEndAt" TIMESTAMP(3),
    "eventLocation" TEXT NOT NULL,
    "eventCity" TEXT NOT NULL,
    "eventState" TEXT NOT NULL,
    "subtotalMinor" INTEGER NOT NULL,
    "discountMinor" INTEGER NOT NULL DEFAULT 0,
    "totalAmountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "requiredAdvanceMinor" INTEGER NOT NULL,
    "remainingBalanceMinor" INTEGER NOT NULL,
    "cancellationPolicy" "CancellationPolicyType" NOT NULL,
    "termsAndConditions" TEXT,
    "validityHours" INTEGER NOT NULL DEFAULT 48,
    "expiresAt" TIMESTAMP(3),
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "sentAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "withdrawalReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_item" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "quantity" INTEGER NOT NULL,
    "unitPriceMinor" INTEGER NOT NULL,
    "lineTotalMinor" INTEGER NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quotation_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_status_history" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "fromStatus" "QuotationStatus",
    "toStatus" "QuotationStatus" NOT NULL,
    "changedById" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quotation_enquiryId_status_idx" ON "quotation"("enquiryId", "status");

-- CreateIndex
CREATE INDEX "quotation_vendorId_status_createdAt_idx" ON "quotation"("vendorId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "quotation_consumerId_status_createdAt_idx" ON "quotation"("consumerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "quotation_status_expiresAt_idx" ON "quotation"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_enquiryId_revisionNumber_key" ON "quotation"("enquiryId", "revisionNumber");

-- CreateIndex
CREATE INDEX "quotation_item_quotationId_displayOrder_idx" ON "quotation_item"("quotationId", "displayOrder");

-- CreateIndex
CREATE INDEX "quotation_status_history_quotationId_createdAt_idx" ON "quotation_status_history"("quotationId", "createdAt");

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "enquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_parentQuotationId_fkey" FOREIGN KEY ("parentQuotationId") REFERENCES "quotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_status_history" ADD CONSTRAINT "quotation_status_history_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_status_history" ADD CONSTRAINT "quotation_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Financial & concurrency integrity constraints for quotations
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_subtotal_positive_check" CHECK ("subtotalMinor" > 0);
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_discount_bounds_check" CHECK ("discountMinor" >= 0 AND "discountMinor" < "subtotalMinor");
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_total_math_check" CHECK ("totalAmountMinor" = "subtotalMinor" - "discountMinor" AND "totalAmountMinor" > 0);
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_advance_bounds_check" CHECK ("requiredAdvanceMinor" > 0 AND "requiredAdvanceMinor" <= "totalAmountMinor");
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_balance_math_check" CHECK ("remainingBalanceMinor" = "totalAmountMinor" - "requiredAdvanceMinor" AND "remainingBalanceMinor" >= 0);
ALTER TABLE "quotation" ADD CONSTRAINT "quotation_validity_positive_check" CHECK ("validityHours" > 0);
ALTER TABLE "quotation_item" ADD CONSTRAINT "quotation_item_math_check" CHECK ("quantity" > 0 AND "unitPriceMinor" > 0 AND "lineTotalMinor" = "quantity" * "unitPriceMinor");
CREATE UNIQUE INDEX "quotation_one_accepted_per_enquiry_idx" ON "quotation"("enquiryId") WHERE "status" = 'ACCEPTED';
