import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../utils/ApiError.js';
import { categoriesRepository } from '../categories/categories.repository.js';
import { vendorsService } from '../vendors/vendors.service.js';
import { servicesRepository } from './services.repository.js';
import type {
  CreateServiceInput,
  UpdateServiceInput,
} from './services.validator.js';

async function assertActiveCategory(categoryId: string): Promise<void> {
  const category = await categoriesRepository.findById(categoryId);
  if (!category || !category.isActive) {
    throw ApiError.badRequest('Selected category is invalid or inactive');
  }
}

export const servicesService = {
  async createService(ownerId: string, input: CreateServiceInput) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    await assertActiveCategory(input.categoryId);

    return servicesRepository.create({
      vendor: { connect: { id: vendor.id } },
      category: { connect: { id: input.categoryId } },
      name: input.name,
      description: input.description,
      startingPriceMinor: input.startingPriceMinor,
      currency: input.currency,
      pricingDescription: input.pricingDescription ?? null,
      isActive: true,
    });
  },

  async listMyServices(ownerId: string, includeInactive: boolean) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    return servicesRepository.findByVendorId(vendor.id, includeInactive);
  },

  async getMyServiceById(ownerId: string, serviceId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    const service = await servicesRepository.findByIdForVendor(
      serviceId,
      vendor.id
    );
    if (!service) {
      throw ApiError.notFound('Service not found');
    }
    return service;
  },

  async updateMyService(
    ownerId: string,
    serviceId: string,
    input: UpdateServiceInput
  ) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const existing = await servicesRepository.findByIdForVendor(
      serviceId,
      vendor.id
    );
    if (!existing) {
      throw ApiError.notFound('Service not found');
    }

    if (input.categoryId !== undefined) {
      await assertActiveCategory(input.categoryId);
    }

    const updateData: Prisma.ServiceUpdateInput = {};
    if (input.categoryId !== undefined) {
      updateData.category = { connect: { id: input.categoryId } };
    }
    if (input.name !== undefined) {
      updateData.name = input.name;
    }
    if (input.description !== undefined) {
      updateData.description = input.description;
    }
    if (input.startingPriceMinor !== undefined) {
      updateData.startingPriceMinor = input.startingPriceMinor;
    }
    if (input.currency !== undefined) {
      updateData.currency = input.currency;
    }
    if (input.pricingDescription !== undefined) {
      updateData.pricingDescription = input.pricingDescription;
    }
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
    }

    return servicesRepository.updateById(existing.id, updateData);
  },

  async deactivateMyService(ownerId: string, serviceId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const existing = await servicesRepository.findByIdForVendor(
      serviceId,
      vendor.id
    );
    if (!existing) {
      throw ApiError.notFound('Service not found');
    }

    return servicesRepository.updateById(existing.id, { isActive: false });
  },
};
