-- CreateEnum
CREATE TYPE "VendorBusinessType" AS ENUM ('INDIVIDUAL', 'PROPRIETORSHIP', 'PARTNERSHIP', 'COMPANY', 'OTHER');

-- CreateEnum
CREATE TYPE "VerificationApplicationStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "VerificationDocumentType" AS ENUM ('GOVERNMENT_ID', 'PAN_CARD', 'ADDRESS_PROOF', 'BUSINESS_REGISTRATION', 'GST_CERTIFICATE', 'SUPPORTING_DOCUMENT');

-- CreateEnum
CREATE TYPE "DocumentScanStatus" AS ENUM ('PENDING_SCAN', 'CLEAN', 'INFECTED', 'SCAN_FAILED');

-- CreateEnum
CREATE TYPE "DocumentReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "VendorPenaltyType" AS ENUM ('WARNING', 'RANKING_PENALTY', 'VERIFICATION_REVOCATION', 'UNPUBLICATION', 'SUSPENSION', 'BOOKING_RESTRICTION', 'PERMANENT_BAN');

-- AlterEnum
ALTER TYPE "VendorOperationalStatus" ADD VALUE 'BANNED';

-- AlterTable
ALTER TABLE "vendor" ADD COLUMN     "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "vendor_phone_otp" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_phone_otp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_verification" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "businessType" "VendorBusinessType" NOT NULL,
    "status" "VerificationApplicationStatus" NOT NULL DEFAULT 'DRAFT',
    "consentAccepted" BOOLEAN NOT NULL DEFAULT false,
    "consentAcceptedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "rejectionReason" TEXT,
    "internalReviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_document" (
    "id" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "documentType" "VerificationDocumentType" NOT NULL,
    "sanitizedFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "scanStatus" "DocumentScanStatus" NOT NULL DEFAULT 'PENDING_SCAN',
    "scanCompletedAt" TIMESTAMP(3),
    "reviewStatus" "DocumentReviewStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "deletionReason" TEXT,
    "retentionExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_document_content" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "encryptedData" BYTEA NOT NULL,
    "initializationVector" BYTEA NOT NULL,
    "authenticationTag" BYTEA NOT NULL,
    "encryptionKeyVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_document_content_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_penalty" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "penaltyType" "VendorPenaltyType" NOT NULL,
    "reason" TEXT NOT NULL,
    "rankingPenalty" INTEGER NOT NULL DEFAULT 0,
    "issuedById" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "revocationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_penalty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "previousState" JSONB,
    "newState" JSONB,
    "reason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vendor_phone_otp_vendorId_createdAt_idx" ON "vendor_phone_otp"("vendorId", "createdAt");

-- CreateIndex
CREATE INDEX "vendor_verification_vendorId_status_idx" ON "vendor_verification"("vendorId", "status");

-- CreateIndex
CREATE INDEX "vendor_verification_status_submittedAt_idx" ON "vendor_verification"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "verification_document_verificationId_idx" ON "verification_document"("verificationId");

-- CreateIndex
CREATE INDEX "verification_document_scanStatus_idx" ON "verification_document"("scanStatus");

-- CreateIndex
CREATE INDEX "verification_document_deletedAt_idx" ON "verification_document"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "verification_document_content_documentId_key" ON "verification_document_content"("documentId");

-- CreateIndex
CREATE INDEX "vendor_penalty_vendorId_revokedAt_expiresAt_idx" ON "vendor_penalty"("vendorId", "revokedAt", "expiresAt");

-- CreateIndex
CREATE INDEX "vendor_penalty_vendorId_penaltyType_idx" ON "vendor_penalty"("vendorId", "penaltyType");

-- CreateIndex
CREATE INDEX "audit_log_actorUserId_idx" ON "audit_log"("actorUserId");

-- CreateIndex
CREATE INDEX "audit_log_action_idx" ON "audit_log"("action");

-- CreateIndex
CREATE INDEX "audit_log_targetType_targetId_idx" ON "audit_log"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "audit_log_createdAt_idx" ON "audit_log"("createdAt");

-- AddForeignKey
ALTER TABLE "vendor_phone_otp" ADD CONSTRAINT "vendor_phone_otp_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_verification" ADD CONSTRAINT "vendor_verification_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_verification" ADD CONSTRAINT "vendor_verification_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_document" ADD CONSTRAINT "verification_document_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "vendor_verification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_document" ADD CONSTRAINT "verification_document_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_document_content" ADD CONSTRAINT "verification_document_content_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "verification_document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_penalty" ADD CONSTRAINT "vendor_penalty_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_penalty" ADD CONSTRAINT "vendor_penalty_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_penalty" ADD CONSTRAINT "vendor_penalty_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enforce at most one active (DRAFT or PENDING_REVIEW) verification application per vendor
CREATE UNIQUE INDEX "vendor_verification_one_active_per_vendor_idx"
ON "vendor_verification" ("vendorId")
WHERE "status" IN ('DRAFT', 'PENDING_REVIEW');

-- Enforce non-negative ranking penalty
ALTER TABLE "vendor_penalty" ADD CONSTRAINT "vendor_penalty_rankingPenalty_check" CHECK ("rankingPenalty" >= 0);
