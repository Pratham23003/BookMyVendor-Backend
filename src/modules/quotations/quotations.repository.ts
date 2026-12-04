import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  QuotationStatus,
  VendorPenaltyType,
} from '../../generated/prisma/enums.js';
import { buildActivePenaltyWhere } from '../discovery/discovery.repository.js';

const QUOTATION_BLOCKING_PENALTIES: VendorPenaltyType[] = [
  VendorPenaltyType.PERMANENT_BAN,
  VendorPenaltyType.SUSPENSION,
  VendorPenaltyType.UNPUBLICATION,
  VendorPenaltyType.VERIFICATION_REVOCATION,
  VendorPenaltyType.BOOKING_RESTRICTION,
];

export const quotationDetailSelect = {
  id: true,
  enquiryId: true,
  vendorId: true,
  consumerId: true,
  serviceId: true,
  parentQuotationId: true,
  rootQuotationId: true,
  revisionNumber: true,
  title: true,
  serviceRequirements: true,
  eventStartAt: true,
  eventEndAt: true,
  eventLocation: true,
  eventCity: true,
  eventState: true,
  subtotalMinor: true,
  discountMinor: true,
  totalAmountMinor: true,
  currency: true,
  requiredAdvanceMinor: true,
  remainingBalanceMinor: true,
  cancellationPolicy: true,
  termsAndConditions: true,
  validityHours: true,
  expiresAt: true,
  status: true,
  sentAt: true,
  acceptedAt: true,
  rejectedAt: true,
  withdrawnAt: true,
  expiredAt: true,
  supersededAt: true,
  rejectionReason: true,
  withdrawalReason: true,
  createdAt: true,
  updatedAt: true,
  items: {
    orderBy: { displayOrder: 'asc' },
    select: {
      id: true,
      title: true,
      description: true,
      quantity: true,
      unitPriceMinor: true,
      lineTotalMinor: true,
      displayOrder: true,
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      changedById: true,
      reason: true,
      createdAt: true,
    },
  },
  consumer: {
    select: {
      id: true,
      name: true,
    },
  },
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
      city: true,
      state: true,
      logoUrl: true,
    },
  },
} satisfies Prisma.QuotationSelect;

export const quotationsRepository = {
  async findEnquiryForQuotation(
    enquiryId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.enquiry.findUnique({
      where: { id: enquiryId },
      select: {
        id: true,
        consumerId: true,
        vendorId: true,
        serviceId: true,
        eventType: true,
        eventStartAt: true,
        eventEndAt: true,
        eventLocation: true,
        eventCity: true,
        eventState: true,
        status: true,
        vendor: {
          select: {
            id: true,
            ownerId: true,
            verificationStatus: true,
            operationalStatus: true,
            isPublished: true,
            owner: {
              select: { status: true },
            },
            penalties: {
              where: {
                ...buildActivePenaltyWhere(),
                penaltyType: { in: QUOTATION_BLOCKING_PENALTIES },
              },
              select: { id: true, penaltyType: true },
            },
            services: {
              where: {
                isActive: true,
                category: { isActive: true },
              },
              select: { id: true },
            },
          },
        },
      },
    });
  },

  async findById(
    quotationId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.quotation.findUnique({
      where: { id: quotationId },
      select: quotationDetailSelect,
    });
  },

  async lockEnquiry(tx: Prisma.TransactionClient, enquiryId: string) {
    await tx.$executeRaw`SELECT id FROM "enquiry" WHERE id = ${enquiryId} FOR UPDATE`;
  },

  async getNextRevisionNumber(tx: Prisma.TransactionClient, enquiryId: string) {
    const agg = await tx.quotation.aggregate({
      where: { enquiryId },
      _max: { revisionNumber: true },
    });
    return (agg._max.revisionNumber ?? 0) + 1;
  },

  async findAcceptedOnEnquiry(
    enquiryId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.quotation.findFirst({
      where: { enquiryId, status: QuotationStatus.ACCEPTED },
      select: { id: true },
    });
  },

  async findActiveSentOnEnquiry(
    enquiryId: string,
    now: Date,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.quotation.findFirst({
      where: {
        enquiryId,
        status: QuotationStatus.SENT,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { id: true },
    });
  },

  async markExpiredIfDue(
    quotationId: string,
    actorUserId: string,
    now: Date = new Date(),
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<boolean> {
    const res = await db.quotation.updateMany({
      where: {
        id: quotationId,
        status: QuotationStatus.SENT,
        expiresAt: { lte: now },
      },
      data: {
        status: QuotationStatus.EXPIRED,
        expiredAt: now,
      },
    });
    if (res.count > 0) {
      await db.quotationStatusHistory.create({
        data: {
          quotationId,
          fromStatus: QuotationStatus.SENT,
          toStatus: QuotationStatus.EXPIRED,
          changedById: actorUserId,
          reason: 'Quotation validity period expired',
        },
      });
      return true;
    }
    return false;
  },

  async listForUser(
    userId: string,
    options: {
      role: 'all' | 'consumer' | 'vendor';
      status?: QuotationStatus;
      enquiryId?: string;
      skip: number;
      take: number;
    }
  ) {
    let roleWhere: Prisma.QuotationWhereInput;
    if (options.role === 'consumer') {
      roleWhere = { consumerId: userId };
    } else if (options.role === 'vendor') {
      roleWhere = { vendor: { ownerId: userId } };
    } else {
      roleWhere = {
        OR: [{ consumerId: userId }, { vendor: { ownerId: userId } }],
      };
    }

    const where: Prisma.QuotationWhereInput = {
      ...roleWhere,
      ...(options.status ? { status: options.status } : {}),
      ...(options.enquiryId ? { enquiryId: options.enquiryId } : {}),
    };

    const [totalItems, items] = await prisma.$transaction([
      prisma.quotation.count({ where }),
      prisma.quotation.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
        select: quotationDetailSelect,
      }),
    ]);

    return { totalItems, items };
  },
};
