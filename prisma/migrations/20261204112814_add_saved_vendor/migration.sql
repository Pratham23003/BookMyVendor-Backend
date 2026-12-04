-- CreateTable
CREATE TABLE "saved_vendor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_vendor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saved_vendor_userId_createdAt_idx" ON "saved_vendor"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "saved_vendor_vendorId_idx" ON "saved_vendor"("vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "saved_vendor_userId_vendorId_key" ON "saved_vendor"("userId", "vendorId");

-- AddForeignKey
ALTER TABLE "saved_vendor" ADD CONSTRAINT "saved_vendor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_vendor" ADD CONSTRAINT "saved_vendor_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
