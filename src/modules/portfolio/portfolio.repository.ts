import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

const portfolioInclude = {
  media: {
    orderBy: { displayOrder: 'asc' as const },
  },
} satisfies Prisma.PortfolioInclude;

export const portfolioRepository = {
  async findAllByVendorId(vendorId: string) {
    return prisma.portfolio.findMany({
      where: { vendorId },
      orderBy: { createdAt: 'desc' },
      include: portfolioInclude,
    });
  },

  async findByIdForVendor(portfolioId: string, vendorId: string) {
    return prisma.portfolio.findFirst({
      where: { id: portfolioId, vendorId },
      include: portfolioInclude,
    });
  },

  async updateById(portfolioId: string, data: Prisma.PortfolioUpdateInput) {
    return prisma.portfolio.update({
      where: { id: portfolioId },
      data,
      include: portfolioInclude,
    });
  },

  async deleteById(portfolioId: string) {
    return prisma.portfolio.delete({
      where: { id: portfolioId },
    });
  },

  async findMediaByIdForVendor(
    mediaId: string,
    portfolioId: string,
    vendorId: string
  ) {
    return prisma.portfolioMedia.findFirst({
      where: {
        id: mediaId,
        portfolioId,
        portfolio: {
          vendorId,
        },
      },
    });
  },

  async deleteMediaById(mediaId: string) {
    return prisma.portfolioMedia.delete({
      where: { id: mediaId },
    });
  },
};
