-- AlterTable
ALTER TABLE "vendor" ADD COLUMN     "coverImagePublicId" TEXT,
ADD COLUMN     "logoPublicId" TEXT;

-- CreateTable
CREATE TABLE "portfolio" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "eventType" TEXT,
    "eventDate" TIMESTAMP(3),
    "location" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portfolio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolio_media" (
    "id" TEXT NOT NULL,
    "portfolioId" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "secureUrl" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "format" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "altText" TEXT,
    "displayOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "portfolio_vendorId_idx" ON "portfolio"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_media_publicId_key" ON "portfolio_media"("publicId");

-- CreateIndex
CREATE INDEX "portfolio_media_portfolioId_idx" ON "portfolio_media"("portfolioId");

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_media_portfolioId_displayOrder_key" ON "portfolio_media"("portfolioId", "displayOrder");

-- AddForeignKey
ALTER TABLE "portfolio" ADD CONSTRAINT "portfolio_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portfolio_media" ADD CONSTRAINT "portfolio_media_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce positive minor-unit pricing at database level
ALTER TABLE "service" ADD CONSTRAINT "service_startingPriceMinor_check" CHECK ("startingPriceMinor" > 0);
