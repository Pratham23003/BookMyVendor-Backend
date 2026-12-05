import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  EnquiryStatus,
  QuotationStatus,
  VendorPenaltyType,
} from '../../generated/prisma/enums.js';
import { buildActivePenaltyWhere } from '../discovery/discovery.repository.js';

const ENQUIRY_BLOCKING_PENALTIES: VendorPenaltyType[] = [
  VendorPenaltyType.PERMANENT_BAN,
  VendorPenaltyType.SUSPENSION,
  VendorPenaltyType.UNPUBLICATION,
  VendorPenaltyType.VERIFICATION_REVOCATION,
  VendorPenaltyType.BOOKING_RESTRICTION,
];

const enquiryDetailSelect = {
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
  requirements: true,
  budgetMinor: true,
  currency: true,
  status: true,
  declineReason: true,
  cancellationReason: true,
  declinedAt: true,
  cancelledAt: true,
  closedAt: true,
  createdAt: true,
  updatedAt: true,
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
  service: {
    select: {
      id: true,
      name: true,
      startingPriceMinor: true,
      currency: true,
    },
  },
} satisfies Prisma.EnquirySelect;

export const enquiriesRepository = {
  async findVendorForEnquiry(vendorId: string, now: Date = new Date()) {
    return prisma.vendor.findUnique({
      where: { id: vendorId },
      select: {
        id: true,
        ownerId: true,
        verificationStatus: true,
        operationalStatus: true,
        isPublished: true,
        owner: {
          select: {
            status: true,
          },
        },
        penalties: {
          where: {
            ...buildActivePenaltyWhere(now),
            penaltyType: { in: ENQUIRY_BLOCKING_PENALTIES },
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
    });
  },

  async findActiveServiceForVendor(serviceId: string, vendorId: string) {
    return prisma.service.findFirst({
      where: {
        id: serviceId,
        vendorId,
        isActive: true,
        category: { isActive: true },
      },
      select: {
        id: true,
      },
    });
  },

  async findDuplicateActiveEnquiry(params: {
    consumerId: string;
    vendorId: string;
    serviceId?: string;
    eventStartAt: Date;
  }) {
    return prisma.enquiry.findFirst({
      where: {
        consumerId: params.consumerId,
        vendorId: params.vendorId,
        serviceId: params.serviceId ?? null,
        eventStartAt: params.eventStartAt,
        status: { in: [EnquiryStatus.OPEN, EnquiryStatus.IN_DISCUSSION] },
      },
      select: { id: true },
    });
  },

  async countActiveEnquiriesToVendor(consumerId: string, vendorId: string) {
    return prisma.enquiry.count({
      where: {
        consumerId,
        vendorId,
        status: { in: [EnquiryStatus.OPEN, EnquiryStatus.IN_DISCUSSION] },
      },
    });
  },

  async createWithConversation(params: {
    enquiry: Prisma.EnquiryCreateInput;
    consumerId: string;
    vendorId: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.enquiry.create({
        data: params.enquiry,
        select: enquiryDetailSelect,
      });
      await tx.conversation.create({
        data: {
          enquiryId: created.id,
          consumerId: params.consumerId,
          vendorId: params.vendorId,
        },
      });
      return created;
    });
  },

  async findById(enquiryId: string) {
    return prisma.enquiry.findUnique({
      where: { id: enquiryId },
      select: enquiryDetailSelect,
    });
  },

  async listByConsumer(
    consumerId: string,
    options: { status?: EnquiryStatus; skip: number; take: number }
  ) {
    const where: Prisma.EnquiryWhereInput = {
      consumerId,
      ...(options.status ? { status: options.status } : {}),
    };
    const [totalItems, items] = await prisma.$transaction([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
        select: enquiryDetailSelect,
      }),
    ]);
    return { totalItems, items };
  },

  async listByVendor(
    vendorId: string,
    options: { status?: EnquiryStatus; skip: number; take: number }
  ) {
    const where: Prisma.EnquiryWhereInput = {
      vendorId,
      ...(options.status ? { status: options.status } : {}),
    };
    const [totalItems, items] = await prisma.$transaction([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: options.skip,
        take: options.take,
        select: enquiryDetailSelect,
      }),
    ]);
    return { totalItems, items };
  },

  async transitionStatus(params: {
    enquiryId: string;
    allowedFrom: EnquiryStatus[];
    data: Prisma.EnquiryUpdateManyMutationInput;
  }) {
    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.enquiry.updateMany({
        where: {
          id: params.enquiryId,
          status: { in: params.allowedFrom },
        },
        data: params.data,
      });
      if (res.count === 0) {
        return 0;
      }
      await tx.quotation.updateMany({
        where: {
          enquiryId: params.enquiryId,
          status: { in: [QuotationStatus.DRAFT, QuotationStatus.SENT] },
        },
        data: {
          status: QuotationStatus.WITHDRAWN,
          withdrawnAt: new Date(),
          withdrawalReason: 'Enquiry cancelled or closed',
        },
      });
      return res.count;
    });
    if (updated === 0) {
      return null;
    }
    return this.findById(params.enquiryId);
  },
};
