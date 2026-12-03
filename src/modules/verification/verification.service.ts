import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import {
  BUSINESS_TYPE_DOCUMENT_RULES,
  VERIFICATION_LIMITS,
  type VerificationBusinessTypeKey,
} from '../../config/verification.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  DocumentReviewStatus,
  DocumentScanStatus,
  VendorBusinessType,
  VendorVerificationStatus,
  VerificationApplicationStatus,
  type VerificationDocumentType,
} from '../../generated/prisma/enums.js';
import { documentScannerService } from '../../integrations/document-scanner.service.js';
import { verificationStorageService } from '../../integrations/verification-storage.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { validateVerificationDocumentBuffer } from '../../utils/document-validator.js';
import { auditService } from '../audit/audit.service.js';
import { vendorsService } from '../vendors/vendors.service.js';
import {
  publicDocumentSelect,
  verificationRepository,
} from './verification.repository.js';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

const GLOBAL_STORAGE_ADVISORY_LOCK_ID = 9042001;

export const verificationService = {
  async createDraftApplication(
    ownerId: string,
    businessType: VendorBusinessType,
    consentAccepted: boolean
  ) {
    if (!consentAccepted) {
      throw ApiError.badRequest(
        'Privacy and verification consent must be accepted'
      );
    }

    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendor.id} FOR UPDATE`;

        const active = await tx.vendorVerification.findFirst({
          where: {
            vendorId: vendor.id,
            status: { in: ['DRAFT', 'PENDING_REVIEW'] },
          },
          select: { id: true, status: true },
        });

        if (active) {
          throw ApiError.conflict(
            `An active verification application (${active.status}) already exists`
          );
        }

        return tx.vendorVerification.create({
          data: {
            vendorId: vendor.id,
            businessType,
            status: VerificationApplicationStatus.DRAFT,
            consentAccepted: true,
            consentAcceptedAt: new Date(),
          },
          select: {
            id: true,
            vendorId: true,
            businessType: true,
            status: true,
            consentAccepted: true,
            consentAcceptedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict(
          'An active verification application already exists'
        );
      }
      throw error;
    }
  },

  async getMyCurrentApplication(ownerId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    const active = await verificationRepository.findActiveByVendorId(vendor.id);
    if (active) return active;
    return verificationRepository.findLatestByVendorId(vendor.id);
  },

  async getMyApplicationHistory(ownerId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    return verificationRepository.findHistoryByVendorId(vendor.id);
  },

  async uploadVerificationDocument(
    ownerId: string,
    documentType: VerificationDocumentType,
    file: Express.Multer.File
  ) {
    verificationStorageService.assertReadyForSensitiveDocuments();

    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const validated = validateVerificationDocumentBuffer(
      file.buffer,
      file.originalname
    );

    const scanResult = await documentScannerService.scanBuffer(file.buffer);
    if (scanResult.status !== DocumentScanStatus.CLEAN) {
      throw ApiError.badRequest(
        scanResult.reason ??
          'Document failed malware screening and was quarantined'
      );
    }

    const retentionExpiresAt = new Date(
      Date.now() +
        VERIFICATION_LIMITS.DOCUMENT_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );

    return prisma.$transaction(
      async (tx) => {
        // Serialize concurrent document uploads against global and per-vendor storage budgets
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${GLOBAL_STORAGE_ADVISORY_LOCK_ID})`;
        await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendor.id} FOR UPDATE`;

        const application = await tx.vendorVerification.findFirst({
          where: {
            vendorId: vendor.id,
            status: { in: ['DRAFT', 'PENDING_REVIEW'] },
          },
          orderBy: { createdAt: 'desc' },
        });

        if (!application) {
          throw ApiError.badRequest(
            'Create a draft verification application before uploading documents'
          );
        }

        if (application.status !== VerificationApplicationStatus.DRAFT) {
          throw ApiError.conflict(
            'Cannot upload documents while verification application is under review'
          );
        }

        const appDocCount = await tx.verificationDocument.count({
          where: { verificationId: application.id, deletedAt: null },
        });
        if (appDocCount >= VERIFICATION_LIMITS.MAX_DOCUMENTS_PER_APPLICATION) {
          throw ApiError.badRequest(
            `Maximum limit of ${VERIFICATION_LIMITS.MAX_DOCUMENTS_PER_APPLICATION} documents per application reached`
          );
        }

        const vendorUsageAgg = await tx.verificationDocument.aggregate({
          where: {
            verification: { vendorId: vendor.id },
            deletedAt: null,
          },
          _sum: { sizeBytes: true },
        });
        const vendorBytes = vendorUsageAgg._sum.sizeBytes ?? 0;
        if (
          vendorBytes + validated.sizeBytes >
          VERIFICATION_LIMITS.MAX_STORAGE_PER_VENDOR_BYTES
        ) {
          throw ApiError.badRequest(
            'Per-vendor verification document storage quota exceeded'
          );
        }

        const globalUsageAgg = await tx.verificationDocument.aggregate({
          where: { deletedAt: null },
          _sum: { sizeBytes: true },
        });
        const globalBytes = globalUsageAgg._sum.sizeBytes ?? 0;
        if (
          globalBytes + validated.sizeBytes >
          VERIFICATION_LIMITS.GLOBAL_STORAGE_LIMIT_BYTES
        ) {
          throw ApiError.badRequest(
            'Global verification document storage budget exceeded'
          );
        }

        const docId = crypto.randomUUID();
        const document = await tx.verificationDocument.create({
          data: {
            id: docId,
            verificationId: application.id,
            documentType,
            sanitizedFileName: validated.sanitizedFileName,
            mimeType: validated.mimeType,
            sizeBytes: validated.sizeBytes,
            scanStatus: DocumentScanStatus.CLEAN,
            scanCompletedAt: new Date(),
            reviewStatus: DocumentReviewStatus.PENDING,
            retentionExpiresAt,
          },
          select: publicDocumentSelect,
        });

        await verificationStorageService.storeEncryptedContent(tx, {
          documentId: document.id,
          verificationId: application.id,
          plaintextBuffer: file.buffer,
        });

        return document;
      },
      { maxWait: 10000, timeout: 15000 }
    );
  },

  async listMyVerificationDocuments(ownerId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    const active = await verificationRepository.findActiveByVendorId(vendor.id);
    if (!active) {
      throw ApiError.notFound('No active verification application found');
    }
    return active.documents;
  },

  async deleteDraftDocument(ownerId: string, documentId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    return prisma.$transaction(async (tx) => {
      const doc = await tx.verificationDocument.findFirst({
        where: {
          id: documentId,
          deletedAt: null,
          verification: { vendorId: vendor.id },
        },
        include: { verification: true },
      });

      if (!doc) {
        throw ApiError.notFound('Verification document not found');
      }

      if (doc.verification.status !== VerificationApplicationStatus.DRAFT) {
        throw ApiError.conflict(
          'Cannot modify or delete documents after application submission'
        );
      }

      await verificationStorageService.deleteEncryptedContent(tx, doc.id);
      await tx.verificationDocument.delete({ where: { id: doc.id } });

      return { id: doc.id };
    });
  },

  async submitApplication(ownerId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    return prisma.$transaction(async (tx) => {
      const owner = await tx.user.findUnique({
        where: { id: ownerId },
        select: { emailVerified: true },
      });
      if (!owner?.emailVerified) {
        throw ApiError.badRequest(
          'Verified user email address is required before submitting verification'
        );
      }

      if (!vendor.phoneVerified) {
        throw ApiError.badRequest(
          'Verified vendor phone number is required before submitting verification'
        );
      }

      const application = await tx.vendorVerification.findFirst({
        where: {
          vendorId: vendor.id,
          status: VerificationApplicationStatus.DRAFT,
        },
        include: {
          documents: {
            where: { deletedAt: null },
          },
        },
      });

      if (!application) {
        throw ApiError.notFound(
          'No draft verification application found to submit'
        );
      }

      if (!application.consentAccepted) {
        throw ApiError.badRequest(
          'Verification consent is required before submission'
        );
      }

      const rules =
        BUSINESS_TYPE_DOCUMENT_RULES[
          application.businessType as VerificationBusinessTypeKey
        ];
      const cleanDocTypes = new Set(
        application.documents
          .filter((d) => d.scanStatus === DocumentScanStatus.CLEAN)
          .map((d) => d.documentType)
      );

      const missingDocs = rules.mandatory.filter(
        (reqType) => !cleanDocTypes.has(reqType)
      );
      if (missingDocs.length > 0) {
        throw ApiError.badRequest(
          `Missing mandatory verification documents: ${missingDocs.join(', ')}`
        );
      }

      const portfolioCount = await tx.portfolio.count({
        where: { vendorId: vendor.id },
      });
      if (portfolioCount < 1) {
        throw ApiError.badRequest(
          'At least one portfolio item is required for portfolio authenticity review'
        );
      }

      const now = new Date();
      const updatedApp = await tx.vendorVerification.update({
        where: { id: application.id },
        data: {
          status: VerificationApplicationStatus.PENDING_REVIEW,
          submittedAt: now,
        },
      });

      await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          verificationStatus: VendorVerificationStatus.PENDING_REVIEW,
        },
      });

      return updatedApp;
    });
  },

  async withdrawApplication(ownerId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    return prisma.$transaction(async (tx) => {
      const application = await tx.vendorVerification.findFirst({
        where: {
          vendorId: vendor.id,
          status: { in: ['DRAFT', 'PENDING_REVIEW'] },
        },
      });

      if (!application) {
        throw ApiError.notFound(
          'No active verification application found to withdraw'
        );
      }

      const updated = await tx.vendorVerification.update({
        where: { id: application.id },
        data: { status: VerificationApplicationStatus.WITHDRAWN },
      });

      if (
        vendor.verificationStatus === VendorVerificationStatus.PENDING_REVIEW
      ) {
        await tx.vendor.update({
          where: { id: vendor.id },
          data: { verificationStatus: VendorVerificationStatus.UNVERIFIED },
        });
      }

      return updated;
    });
  },

  async listAdminVerifications(params: {
    status?: VerificationApplicationStatus;
    page: number;
    limit: number;
  }) {
    const { items, total } =
      await verificationRepository.findAdminPaginated(params);
    return {
      verifications: items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  },

  async getAdminVerificationDetail(verificationId: string) {
    const detail = await verificationRepository.findAdminById(verificationId);
    if (!detail) {
      throw ApiError.notFound('Verification application not found');
    }
    return detail;
  },

  async downloadAdminVerificationDocument(
    adminUserId: string,
    verificationId: string,
    documentId: string
  ) {
    const doc = await prisma.verificationDocument.findFirst({
      where: {
        id: documentId,
        verificationId,
      },
      include: {
        verification: { select: { vendorId: true } },
      },
    });

    if (!doc) {
      await auditService.record(prisma, {
        actorUserId: adminUserId,
        action: 'ADMIN_VERIFICATION_DOCUMENT_ACCESS_FAILED',
        targetType: 'VerificationDocument',
        targetId: documentId,
        reason: 'Document not found for verification application',
        metadata: { verificationId },
      });
      throw ApiError.notFound('Verification document not found');
    }

    if (doc.deletedAt) {
      throw ApiError.notFound('Verification document content has been deleted');
    }

    if (doc.scanStatus !== DocumentScanStatus.CLEAN) {
      throw ApiError.forbidden(
        'Document cannot be accessed because malware screening did not pass'
      );
    }

    const buffer = await verificationStorageService.retrieveDecryptedContent({
      documentId: doc.id,
      verificationId: doc.verificationId,
    });

    await auditService.record(prisma, {
      actorUserId: adminUserId,
      action: 'ADMIN_VERIFICATION_DOCUMENT_ACCESSED',
      targetType: 'VerificationDocument',
      targetId: doc.id,
      metadata: {
        verificationId: doc.verificationId,
        vendorId: doc.verification.vendorId,
        documentType: doc.documentType,
      },
    });

    return {
      buffer,
      mimeType: doc.mimeType,
      sanitizedFileName: doc.sanitizedFileName,
    };
  },

  async reviewDocument(
    adminUserId: string,
    verificationId: string,
    documentId: string,
    decision: 'APPROVE' | 'REJECT',
    reason?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const doc = await tx.verificationDocument.findFirst({
        where: { id: documentId, verificationId, deletedAt: null },
        include: { verification: true },
      });
      if (!doc) throw ApiError.notFound('Verification document not found');
      if (
        doc.verification.status !== VerificationApplicationStatus.PENDING_REVIEW
      ) {
        throw ApiError.badRequest(
          'Documents can only be reviewed while application is PENDING_REVIEW'
        );
      }
      if (doc.scanStatus !== DocumentScanStatus.CLEAN) {
        throw ApiError.badRequest('Cannot approve/review non-CLEAN document');
      }

      const nextStatus =
        decision === 'APPROVE'
          ? DocumentReviewStatus.APPROVED
          : DocumentReviewStatus.REJECTED;

      const updated = await tx.verificationDocument.update({
        where: { id: doc.id },
        data: {
          reviewStatus: nextStatus,
          rejectionReason: decision === 'REJECT' ? (reason ?? null) : null,
          reviewedById: adminUserId,
          reviewedAt: new Date(),
        },
        select: publicDocumentSelect,
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action:
          decision === 'APPROVE'
            ? 'ADMIN_VERIFICATION_DOCUMENT_APPROVED'
            : 'ADMIN_VERIFICATION_DOCUMENT_REJECTED',
        targetType: 'VerificationDocument',
        targetId: doc.id,
        previousState: { reviewStatus: doc.reviewStatus },
        newState: { reviewStatus: updated.reviewStatus },
        reason: reason ?? null,
        metadata: { verificationId },
      });

      return updated;
    });
  },

  async adminDeleteDocument(
    adminUserId: string,
    verificationId: string,
    documentId: string,
    reason: string
  ) {
    return prisma.$transaction(async (tx) => {
      const doc = await tx.verificationDocument.findFirst({
        where: { id: documentId, verificationId, deletedAt: null },
      });
      if (!doc) throw ApiError.notFound('Verification document not found');

      await verificationStorageService.deleteEncryptedContent(tx, doc.id);

      const updated = await tx.verificationDocument.update({
        where: { id: doc.id },
        data: {
          deletedAt: new Date(),
          deletedById: adminUserId,
          deletionReason: reason,
        },
        select: publicDocumentSelect,
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'ADMIN_VERIFICATION_DOCUMENT_DELETED',
        targetType: 'VerificationDocument',
        targetId: doc.id,
        previousState: { deletedAt: null },
        newState: { deletedAt: updated.deletedAt?.toISOString() },
        reason,
        metadata: { verificationId, releasedBytes: doc.sizeBytes },
      });

      return updated;
    });
  },

  async approveVerificationApplication(
    adminUserId: string,
    verificationId: string,
    internalReviewNotes?: string
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "vendor_verification" WHERE id = ${verificationId} FOR UPDATE`;

      const application = await tx.vendorVerification.findUnique({
        where: { id: verificationId },
        include: {
          vendor: {
            include: { owner: { select: { emailVerified: true } } },
          },
          documents: { where: { deletedAt: null } },
        },
      });

      if (!application) {
        throw ApiError.notFound('Verification application not found');
      }

      if (application.vendor.ownerId === adminUserId) {
        throw ApiError.forbidden(
          'Administrators cannot approve their own verification application'
        );
      }

      if (application.status !== VerificationApplicationStatus.PENDING_REVIEW) {
        throw ApiError.badRequest(
          'Only PENDING_REVIEW verification applications can be approved'
        );
      }

      if (
        !application.vendor.owner.emailVerified ||
        !application.vendor.phoneVerified
      ) {
        throw ApiError.badRequest(
          'Vendor email and phone verification must both be active to approve'
        );
      }

      const rules =
        BUSINESS_TYPE_DOCUMENT_RULES[
          application.businessType as VerificationBusinessTypeKey
        ];
      const approvedCleanTypes = new Set(
        application.documents
          .filter(
            (d) =>
              d.scanStatus === DocumentScanStatus.CLEAN &&
              d.reviewStatus === DocumentReviewStatus.APPROVED
          )
          .map((d) => d.documentType)
      );

      const missingApprovedDocs = rules.mandatory.filter(
        (reqType) => !approvedCleanTypes.has(reqType)
      );
      if (missingApprovedDocs.length > 0) {
        throw ApiError.badRequest(
          `All mandatory documents must be approved before application approval. Missing/unapproved: ${missingApprovedDocs.join(', ')}`
        );
      }

      const hasRejectedDoc = application.documents.some(
        (d) => d.reviewStatus === DocumentReviewStatus.REJECTED
      );
      if (hasRejectedDoc) {
        throw ApiError.badRequest(
          'Cannot approve verification application while rejected documents remain'
        );
      }

      const now = new Date();
      const updatedApp = await tx.vendorVerification.update({
        where: { id: application.id },
        data: {
          status: VerificationApplicationStatus.APPROVED,
          reviewedAt: now,
          reviewedById: adminUserId,
          internalReviewNotes:
            internalReviewNotes ?? application.internalReviewNotes,
        },
      });

      const updatedVendor = await tx.vendor.update({
        where: { id: application.vendorId },
        data: {
          verificationStatus: VendorVerificationStatus.VERIFIED,
          verifiedAt: now,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'ADMIN_VERIFICATION_APPROVED',
        targetType: 'VendorVerification',
        targetId: application.id,
        previousState: {
          applicationStatus: application.status,
          vendorVerificationStatus: application.vendor.verificationStatus,
        },
        newState: {
          applicationStatus: updatedApp.status,
          vendorVerificationStatus: updatedVendor.verificationStatus,
        },
        metadata: { vendorId: application.vendorId },
      });

      return { verification: updatedApp, vendor: updatedVendor };
    });
  },

  async rejectVerificationApplication(
    adminUserId: string,
    verificationId: string,
    reason: string,
    internalReviewNotes?: string
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "vendor_verification" WHERE id = ${verificationId} FOR UPDATE`;

      const application = await tx.vendorVerification.findUnique({
        where: { id: verificationId },
        include: { vendor: true },
      });

      if (!application) {
        throw ApiError.notFound('Verification application not found');
      }

      if (application.status !== VerificationApplicationStatus.PENDING_REVIEW) {
        throw ApiError.badRequest(
          'Only PENDING_REVIEW verification applications can be rejected'
        );
      }

      const now = new Date();
      const updatedApp = await tx.vendorVerification.update({
        where: { id: application.id },
        data: {
          status: VerificationApplicationStatus.REJECTED,
          reviewedAt: now,
          reviewedById: adminUserId,
          rejectionReason: reason,
          internalReviewNotes:
            internalReviewNotes ?? application.internalReviewNotes,
        },
      });

      const updatedVendor = await tx.vendor.update({
        where: { id: application.vendorId },
        data: {
          verificationStatus: VendorVerificationStatus.REJECTED,
          isPublished: false,
        },
      });

      await auditService.record(tx, {
        actorUserId: adminUserId,
        action: 'ADMIN_VERIFICATION_REJECTED',
        targetType: 'VendorVerification',
        targetId: application.id,
        previousState: {
          applicationStatus: application.status,
          vendorVerificationStatus: application.vendor.verificationStatus,
        },
        newState: {
          applicationStatus: updatedApp.status,
          vendorVerificationStatus: updatedVendor.verificationStatus,
        },
        reason,
        metadata: { vendorId: application.vendorId },
      });

      return { verification: updatedApp, vendor: updatedVendor };
    });
  },

  async getStorageUsageStats() {
    const [activeAgg, deletedCount] = await Promise.all([
      prisma.verificationDocument.aggregate({
        where: { deletedAt: null },
        _count: { id: true },
        _sum: { sizeBytes: true },
      }),
      prisma.verificationDocument.count({
        where: { deletedAt: { not: null } },
      }),
    ]);

    const totalRetainedBytes = activeAgg._sum.sizeBytes ?? 0;
    const globalLimitBytes = VERIFICATION_LIMITS.GLOBAL_STORAGE_LIMIT_BYTES;

    return {
      activeDocumentCount: activeAgg._count.id,
      deletedDocumentCount: deletedCount,
      totalRetainedBytes,
      perVendorLimitBytes: VERIFICATION_LIMITS.MAX_STORAGE_PER_VENDOR_BYTES,
      globalLimitBytes,
      globalUtilizationPercent: Number(
        ((totalRetainedBytes / globalLimitBytes) * 100).toFixed(2)
      ),
    };
  },
};
