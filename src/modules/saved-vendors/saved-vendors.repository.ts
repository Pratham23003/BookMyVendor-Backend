import { prisma } from '../../config/database.js';
import {
  buildMatchingServiceWhere,
  buildPublicVendorEligibilityWhere,
} from '../discovery/discovery.repository.js';

export const savedVendorsRepository = {
  async findEligibleVendorById(vendorId: string, now: Date = new Date()) {
    return prisma.vendor.findFirst({
      where: {
        id: vendorId,
        ...buildPublicVendorEligibilityWhere(now),
      },
      select: {
        id: true,
        businessName: true,
        slug: true,
        city: true,
        state: true,
        logoUrl: true,
        verificationStatus: true,
      },
    });
  },

  async saveVendor(userId: string, vendorId: string) {
    await prisma.savedVendor.createMany({
      data: { userId, vendorId },
      skipDuplicates: true,
    });

    return prisma.savedVendor.findUniqueOrThrow({
      where: {
        userId_vendorId: {
          userId,
          vendorId,
        },
      },
      select: {
        id: true,
        userId: true,
        vendorId: true,
        createdAt: true,
      },
    });
  },

  async listSavedVendors(userId: string, skip: number, take: number) {
    const [totalItems, records] = await prisma.$transaction([
      prisma.savedVendor.count({ where: { userId } }),
      prisma.savedVendor.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          vendorId: true,
          createdAt: true,
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              description: true,
              city: true,
              state: true,
              country: true,
              logoUrl: true,
              coverImageUrl: true,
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
                  revokedAt: null,
                  startsAt: { lte: new Date() },
                  OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                  penaltyType: {
                    in: [
                      'PERMANENT_BAN',
                      'SUSPENSION',
                      'UNPUBLICATION',
                      'VERIFICATION_REVOCATION',
                    ],
                  },
                },
                select: { id: true },
              },
              services: {
                where: buildMatchingServiceWhere(),
                select: {
                  startingPriceMinor: true,
                  currency: true,
                  category: {
                    select: {
                      id: true,
                      name: true,
                      slug: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    return { totalItems, records };
  },

  async removeSavedVendor(userId: string, vendorId: string) {
    return prisma.savedVendor.deleteMany({
      where: {
        userId,
        vendorId,
      },
    });
  },
};
