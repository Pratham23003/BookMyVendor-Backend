import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

const serviceInclude = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
    },
  },
} satisfies Prisma.ServiceInclude;

export const servicesRepository = {
  async findByVendorId(vendorId: string, includeInactive: boolean) {
    return prisma.service.findMany({
      where: {
        vendorId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { createdAt: 'desc' },
      include: serviceInclude,
    });
  },

  async findByIdForVendor(serviceId: string, vendorId: string) {
    return prisma.service.findFirst({
      where: {
        id: serviceId,
        vendorId,
      },
      include: serviceInclude,
    });
  },

  async create(data: Prisma.ServiceCreateInput) {
    return prisma.service.create({
      data,
      include: serviceInclude,
    });
  },

  async updateById(serviceId: string, data: Prisma.ServiceUpdateInput) {
    return prisma.service.update({
      where: { id: serviceId },
      data,
      include: serviceInclude,
    });
  },
};
