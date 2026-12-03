import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { VerificationApplicationStatus } from '../../generated/prisma/enums.js';

export const publicDocumentSelect = {
  id: true,
  verificationId: true,
  documentType: true,
  sanitizedFileName: true,
  mimeType: true,
  sizeBytes: true,
  scanStatus: true,
  scanCompletedAt: true,
  reviewStatus: true,
  rejectionReason: true,
  reviewedAt: true,
  deletedAt: true,
  retentionExpiresAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VerificationDocumentSelect;

export const verificationRepository = {
  async findActiveByVendorId(vendorId: string) {
    return prisma.vendorVerification.findFirst({
      where: {
        vendorId,
        status: { in: ['DRAFT', 'PENDING_REVIEW'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        vendorId: true,
        businessType: true,
        status: true,
        consentAccepted: true,
        consentAcceptedAt: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        documents: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: publicDocumentSelect,
        },
      },
    });
  },

  async findLatestByVendorId(vendorId: string) {
    return prisma.vendorVerification.findFirst({
      where: { vendorId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        vendorId: true,
        businessType: true,
        status: true,
        consentAccepted: true,
        consentAcceptedAt: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        documents: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: publicDocumentSelect,
        },
      },
    });
  },

  async findHistoryByVendorId(vendorId: string) {
    return prisma.vendorVerification.findMany({
      where: { vendorId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        vendorId: true,
        businessType: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        documents: {
          orderBy: { createdAt: 'asc' },
          select: publicDocumentSelect,
        },
      },
    });
  },

  async findAdminPaginated(params: {
    status?: VerificationApplicationStatus;
    page: number;
    limit: number;
  }) {
    const where: Prisma.VendorVerificationWhereInput = {
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.vendorVerification.findMany({
        where,
        orderBy: [{ submittedAt: 'asc' }, { createdAt: 'desc' }],
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        select: {
          id: true,
          vendorId: true,
          businessType: true,
          status: true,
          submittedAt: true,
          reviewedAt: true,
          reviewedById: true,
          rejectionReason: true,
          createdAt: true,
          updatedAt: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              verificationStatus: true,
              operationalStatus: true,
            },
          },
          _count: {
            select: { documents: true },
          },
        },
      }),
      prisma.vendorVerification.count({ where }),
    ]);

    return { items, total };
  },

  async findAdminById(verificationId: string) {
    return prisma.vendorVerification.findUnique({
      where: { id: verificationId },
      include: {
        vendor: {
          select: {
            id: true,
            ownerId: true,
            businessName: true,
            slug: true,
            contactEmail: true,
            phoneNumber: true,
            phoneVerified: true,
            city: true,
            state: true,
            verificationStatus: true,
            operationalStatus: true,
            isPublished: true,
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
                emailVerified: true,
                status: true,
              },
            },
          },
        },
        documents: {
          orderBy: { createdAt: 'asc' },
          select: {
            ...publicDocumentSelect,
            deletedById: true,
            deletionReason: true,
            reviewedById: true,
          },
        },
      },
    });
  },
};
