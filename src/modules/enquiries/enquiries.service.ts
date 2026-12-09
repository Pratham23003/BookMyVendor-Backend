import {
  AccountStatus,
  EnquiryStatus,
  NotificationCategory,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { vendorsRepository } from '../vendors/vendors.repository.js';
import { enquiriesRepository } from './enquiries.repository.js';
import type {
  CreateEnquiryInput,
  EnquiryReasonBody,
  ListEnquiriesQuery,
} from './enquiries.validator.js';

const ACTIVE_ENQUIRY_STATUSES: EnquiryStatus[] = [
  EnquiryStatus.OPEN,
  EnquiryStatus.IN_DISCUSSION,
];

const MAX_ACTIVE_ENQUIRIES_PER_VENDOR = 5;

function sanitizeEnquiry<
  T extends { vendor: { ownerId: string } & Record<string, unknown> },
>(enquiry: T) {
  const { ownerId: _ownerId, ...publicVendor } = enquiry.vendor;
  return {
    ...enquiry,
    vendor: publicVendor,
  };
}

function formatPagination(page: number, limit: number, totalItems: number) {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1 && totalPages > 0,
  };
}

export const enquiriesService = {
  async createEnquiry(consumerId: string, input: CreateEnquiryInput) {
    const vendor = await enquiriesRepository.findVendorForEnquiry(
      input.vendorId
    );
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }

    if (vendor.ownerId === consumerId) {
      throw ApiError.forbidden(
        'You cannot submit an enquiry to your own vendor business'
      );
    }

    const isVendorEligible =
      vendor.verificationStatus !== VendorVerificationStatus.REJECTED &&
      vendor.verificationStatus !== VendorVerificationStatus.REVOKED &&
      vendor.operationalStatus === VendorOperationalStatus.ACTIVE &&
      vendor.isPublished === true &&
      vendor.owner.status === AccountStatus.ACTIVE &&
      vendor.penalties.length === 0 &&
      vendor.services.length > 0;

    if (!isVendorEligible) {
      throw ApiError.forbidden(
        'Vendor is not currently eligible to receive new enquiries'
      );
    }

    if (input.serviceId) {
      const validService =
        await enquiriesRepository.findActiveServiceForVendor(
          input.serviceId,
          vendor.id
        );
      if (!validService) {
        throw ApiError.badRequest(
          'Selected service is invalid, inactive, or does not belong to this vendor'
        );
      }
    }

    const duplicate = await enquiriesRepository.findDuplicateActiveEnquiry({
      consumerId,
      vendorId: vendor.id,
      ...(input.serviceId ? { serviceId: input.serviceId } : {}),
      eventStartAt: input.eventStartAt,
    });
    if (duplicate) {
      throw ApiError.conflict(
        'An active enquiry for this vendor and event start time already exists'
      );
    }

    const activeCount = await enquiriesRepository.countActiveEnquiriesToVendor(
      consumerId,
      vendor.id
    );
    if (activeCount >= MAX_ACTIVE_ENQUIRIES_PER_VENDOR) {
      throw ApiError.conflict(
        `Maximum of ${MAX_ACTIVE_ENQUIRIES_PER_VENDOR} active enquiries per vendor reached`
      );
    }

    const created = await enquiriesRepository.createWithConversation({
      enquiry: {
        consumer: { connect: { id: consumerId } },
        vendor: { connect: { id: vendor.id } },
        ...(input.serviceId
          ? { service: { connect: { id: input.serviceId } } }
          : {}),
        eventType: input.eventType,
        eventStartAt: input.eventStartAt,
        eventEndAt: input.eventEndAt ?? null,
        eventLocation: input.eventLocation,
        eventCity: input.eventCity,
        eventState: input.eventState,
        requirements: input.requirements,
        budgetMinor: input.budgetMinor ?? null,
        currency: input.currency,
        status: EnquiryStatus.OPEN,
      },
      consumerId,
      vendorId: vendor.id,
    });

    await notificationsService.notifyUserSafely({
      userId: vendor.ownerId,
      category: NotificationCategory.ENQUIRY,
      type: 'ENQUIRY_CREATED',
      title: `New Enquiry: ${created.eventType}`,
      body: `A new enquiry for ${created.eventCity} was submitted.`,
      actionUrl: `/vendors/me/enquiries/${created.id}`,
      entityType: 'Enquiry',
      entityId: created.id,
    });

    return sanitizeEnquiry(created);
  },

  async listConsumerEnquiries(consumerId: string, query: ListEnquiriesQuery) {
    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await enquiriesRepository.listByConsumer(
      consumerId,
      {
        ...(query.status ? { status: query.status } : {}),
        skip,
        take: query.limit,
      }
    );

    return {
      items: items.map(sanitizeEnquiry),
      pagination: formatPagination(query.page, query.limit, totalItems),
    };
  },

  async listVendorEnquiries(ownerId: string, query: ListEnquiriesQuery) {
    const vendor = await vendorsRepository.findByOwnerId(ownerId);
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found');
    }

    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await enquiriesRepository.listByVendor(
      vendor.id,
      {
        ...(query.status ? { status: query.status } : {}),
        skip,
        take: query.limit,
      }
    );

    return {
      items: items.map(sanitizeEnquiry),
      pagination: formatPagination(query.page, query.limit, totalItems),
    };
  },

  async getEnquiryById(userId: string, enquiryId: string) {
    const enquiry = await enquiriesRepository.findById(enquiryId);
    if (!enquiry) {
      throw ApiError.notFound('Enquiry not found');
    }

    const isConsumer = enquiry.consumerId === userId;
    const isVendorOwner = enquiry.vendor.ownerId === userId;
    if (!isConsumer && !isVendorOwner) {
      throw ApiError.forbidden('You do not have access to this enquiry');
    }

    return sanitizeEnquiry(enquiry);
  },

  async declineEnquiry(
    vendorOwnerId: string,
    enquiryId: string,
    body: EnquiryReasonBody
  ) {
    const enquiry = await enquiriesRepository.findById(enquiryId);
    if (!enquiry) {
      throw ApiError.notFound('Enquiry not found');
    }
    if (enquiry.vendor.ownerId !== vendorOwnerId) {
      throw ApiError.forbidden('Only the target vendor can decline this enquiry');
    }

    const updated = await enquiriesRepository.transitionStatus({
      enquiryId,
      allowedFrom: ACTIVE_ENQUIRY_STATUSES,
      data: {
        status: EnquiryStatus.DECLINED,
        declineReason: body.reason ?? null,
        declinedAt: new Date(),
      },
    });
    if (!updated) {
      throw ApiError.conflict(
        `Enquiry in status ${enquiry.status} cannot be declined`
      );
    }

    return sanitizeEnquiry(updated);
  },

  async cancelEnquiry(
    consumerId: string,
    enquiryId: string,
    body: EnquiryReasonBody
  ) {
    const enquiry = await enquiriesRepository.findById(enquiryId);
    if (!enquiry) {
      throw ApiError.notFound('Enquiry not found');
    }
    if (enquiry.consumerId !== consumerId) {
      throw ApiError.forbidden('Only the enquiry consumer can cancel it');
    }

    const updated = await enquiriesRepository.transitionStatus({
      enquiryId,
      allowedFrom: ACTIVE_ENQUIRY_STATUSES,
      data: {
        status: EnquiryStatus.CANCELLED,
        cancellationReason: body.reason ?? null,
        cancelledAt: new Date(),
      },
    });
    if (!updated) {
      throw ApiError.conflict(
        `Enquiry in status ${enquiry.status} cannot be cancelled`
      );
    }

    return sanitizeEnquiry(updated);
  },

  async closeEnquiry(userId: string, enquiryId: string) {
    const enquiry = await enquiriesRepository.findById(enquiryId);
    if (!enquiry) {
      throw ApiError.notFound('Enquiry not found');
    }
    const isConsumer = enquiry.consumerId === userId;
    const isVendorOwner = enquiry.vendor.ownerId === userId;
    if (!isConsumer && !isVendorOwner) {
      throw ApiError.forbidden('You do not have access to this enquiry');
    }

    const updated = await enquiriesRepository.transitionStatus({
      enquiryId,
      allowedFrom: ACTIVE_ENQUIRY_STATUSES,
      data: {
        status: EnquiryStatus.CLOSED,
        closedAt: new Date(),
      },
    });
    if (!updated) {
      throw ApiError.conflict(
        `Enquiry in status ${enquiry.status} cannot be closed`
      );
    }

    return sanitizeEnquiry(updated);
  },
};
