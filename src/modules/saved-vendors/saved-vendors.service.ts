import {
  AccountStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { savedVendorsRepository } from './saved-vendors.repository.js';
import type { ListSavedVendorsQuery } from './saved-vendors.validator.js';

export const savedVendorsService = {
  async saveVendor(userId: string, vendorId: string) {
    const eligibleVendor = await savedVendorsRepository.findEligibleVendorById(
      vendorId
    );
    if (!eligibleVendor) {
      throw ApiError.notFound('Vendor not found or not available');
    }

    const saved = await savedVendorsRepository.saveVendor(userId, vendorId);
    return {
      id: saved.id,
      vendorId: saved.vendorId,
      savedAt: saved.createdAt,
      vendor: eligibleVendor,
    };
  },

  async listSavedVendors(userId: string, query: ListSavedVendorsQuery) {
    const skip = (query.page - 1) * query.limit;
    const { totalItems, records } = await savedVendorsRepository.listSavedVendors(
      userId,
      skip,
      query.limit
    );

    const items = records.map((record) => {
      const v = record.vendor;
      const isAvailable =
        v.verificationStatus !== VendorVerificationStatus.REJECTED &&
        v.verificationStatus !== VendorVerificationStatus.REVOKED &&
        v.operationalStatus === VendorOperationalStatus.ACTIVE &&
        v.isPublished === true &&
        v.owner.status === AccountStatus.ACTIVE &&
        v.penalties.length === 0 &&
        v.services.length > 0;

      if (!isAvailable) {
        return {
          id: record.id,
          vendorId: record.vendorId,
          savedAt: record.createdAt,
          isAvailable: false,
          vendor: null,
        };
      }

      const categoryMap = new Map<
        string,
        { id: string; name: string; slug: string }
      >();
      for (const s of v.services) {
        categoryMap.set(s.category.id, s.category);
      }

      const startingPriceMinor = Math.min(
        ...v.services.map((s) => s.startingPriceMinor)
      );

      return {
        id: record.id,
        vendorId: record.vendorId,
        savedAt: record.createdAt,
        isAvailable: true,
        vendor: {
          id: v.id,
          businessName: v.businessName,
          slug: v.slug,
          description: v.description,
          city: v.city,
          state: v.state,
          country: v.country,
          logoUrl: v.logoUrl,
          coverImageUrl: v.coverImageUrl,
          verificationStatus: v.verificationStatus,
          startingPriceMinor,
          currency: v.services[0]?.currency ?? 'INR',
          categories: Array.from(categoryMap.values()),
        },
      };
    });

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1 && totalPages > 0,
      },
    };
  },

  async removeSavedVendor(userId: string, vendorId: string) {
    const result = await savedVendorsRepository.removeSavedVendor(
      userId,
      vendorId
    );
    if (result.count === 0) {
      throw ApiError.notFound('Saved vendor not found');
    }
    return { vendorId, removed: true };
  },
};
