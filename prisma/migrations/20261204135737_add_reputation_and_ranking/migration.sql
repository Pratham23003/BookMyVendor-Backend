-- CreateEnum
CREATE TYPE "ReputationTier" AS ENUM ('NEW', 'BRONZE', 'SILVER', 'GOLD', 'TOP_RATED');

-- AlterTable
ALTER TABLE "vendor" ADD COLUMN     "reputationScore" DOUBLE PRECISION NOT NULL DEFAULT 50,
ADD COLUMN     "reputationTier" "ReputationTier" NOT NULL DEFAULT 'NEW',
ADD COLUMN     "reputationUpdatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "vendor_reputation_snapshot" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "averageRating" DOUBLE PRECISION NOT NULL,
    "reviewCount" INTEGER NOT NULL,
    "completedBookingsCount" INTEGER NOT NULL,
    "totalBookingsCount" INTEGER NOT NULL,
    "completionRate" DOUBLE PRECISION NOT NULL,
    "vendorCancellationCount" INTEGER NOT NULL,
    "responseRate" DOUBLE PRECISION NOT NULL,
    "activePenaltyScore" DOUBLE PRECISION NOT NULL,
    "reputationScore" DOUBLE PRECISION NOT NULL,
    "tier" "ReputationTier" NOT NULL,
    "breakdown" JSONB NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_reputation_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vendor_reputation_snapshot_vendorId_computedAt_idx" ON "vendor_reputation_snapshot"("vendorId", "computedAt");

-- AddForeignKey
ALTER TABLE "vendor_reputation_snapshot" ADD CONSTRAINT "vendor_reputation_snapshot_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
