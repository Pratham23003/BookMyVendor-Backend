import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const vendorsRepository = {
  async findByOwnerId(ownerId: string) {
    return prisma.vendor.findUnique({
      where: { ownerId },
    });
  },

  async slugExists(slug: string): Promise<boolean> {
    const existing = await prisma.vendor.findUnique({
      where: { slug },
      select: { id: true },
    });
    return Boolean(existing);
  },

  async updateByOwnerId(ownerId: string, data: Prisma.VendorUpdateInput) {
    return prisma.vendor.update({
      where: { ownerId },
      data,
    });
  },
};
