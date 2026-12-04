-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('OPEN', 'IN_DISCUSSION', 'DECLINED', 'CLOSED', 'CANCELLED');

-- CreateTable
CREATE TABLE "enquiry" (
    "id" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "serviceId" TEXT,
    "eventType" TEXT NOT NULL,
    "eventStartAt" TIMESTAMP(3) NOT NULL,
    "eventEndAt" TIMESTAMP(3),
    "eventLocation" TEXT NOT NULL,
    "eventCity" TEXT NOT NULL,
    "eventState" TEXT NOT NULL,
    "requirements" TEXT NOT NULL,
    "budgetMinor" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "EnquiryStatus" NOT NULL DEFAULT 'OPEN',
    "declineReason" TEXT,
    "cancellationReason" TEXT,
    "declinedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "enquiry_consumerId_createdAt_idx" ON "enquiry"("consumerId", "createdAt");

-- CreateIndex
CREATE INDEX "enquiry_vendorId_status_createdAt_idx" ON "enquiry"("vendorId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "enquiry_serviceId_idx" ON "enquiry"("serviceId");

-- AddForeignKey
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_consumerId_fkey" FOREIGN KEY ("consumerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Financial & date integrity checks
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_budgetMinor_positive_check" CHECK ("budgetMinor" IS NULL OR "budgetMinor" > 0);
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_event_dates_check" CHECK ("eventEndAt" IS NULL OR "eventEndAt" >= "eventStartAt");
