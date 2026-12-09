import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AccountStatus,
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';

const BLOCKING_PENALTY_TYPES: VendorPenaltyType[] = [
  VendorPenaltyType.PERMANENT_BAN,
  VendorPenaltyType.SUSPENSION,
  VendorPenaltyType.UNPUBLICATION,
  VendorPenaltyType.VERIFICATION_REVOCATION,
];

export interface DiscoveryServiceFilter {
  categories?: string[];
  minPrice?: number;
  maxPrice?: number;
}

export function buildActivePenaltyWhere(
  now: Date = new Date()
): Prisma.VendorPenaltyWhereInput {
  return {
    revokedAt: null,
    startsAt: { lte: now },
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
}

export function buildMatchingServiceWhere(
  filter: DiscoveryServiceFilter = {}
): Prisma.ServiceWhereInput {
  const categoryWhere: Prisma.CategoryWhereInput = {
    isActive: true,
  };

  if (filter.categories && filter.categories.length > 0) {
    const normalizedSlugs = filter.categories.map((c) => c.toLowerCase());
    categoryWhere.OR = [
      { slug: { in: normalizedSlugs } },
      { id: { in: filter.categories } },
      ...filter.categories.map((c) => ({
        name: { equals: c, mode: 'insensitive' as const },
      })),
    ];
  }

  const priceFilter: Prisma.IntFilter<'Service'> = {};
  if (filter.minPrice !== undefined) {
    priceFilter.gte = filter.minPrice;
  }
  if (filter.maxPrice !== undefined) {
    priceFilter.lte = filter.maxPrice;
  }

  return {
    isActive: true,
    category: categoryWhere,
    ...(filter.minPrice !== undefined || filter.maxPrice !== undefined
      ? { startingPriceMinor: priceFilter }
      : {}),
  };
}

export function buildPublicVendorEligibilityWhere(
  now: Date = new Date()
): Prisma.VendorWhereInput {
  return {
    verificationStatus: {
      notIn: [VendorVerificationStatus.REJECTED, VendorVerificationStatus.REVOKED],
    },
    operationalStatus: VendorOperationalStatus.ACTIVE,
    isPublished: true,
    owner: {
      status: AccountStatus.ACTIVE,
    },
    penalties: {
      none: {
        ...buildActivePenaltyWhere(now),
        penaltyType: { in: BLOCKING_PENALTY_TYPES },
      },
    },
    services: {
      some: buildMatchingServiceWhere(),
    },
  };
}

export const discoveryRepository = {
  async findEligibleVendors(options: {
    query?: string;
    city?: string;
    state?: string;
    serviceFilter: DiscoveryServiceFilter;
    now?: Date;
  }) {
    const now = options.now ?? new Date();
    const eligibilityWhere = buildPublicVendorEligibilityWhere(now);
    const matchingServiceWhere = buildMatchingServiceWhere(options.serviceFilter);

    const andConditions: Prisma.VendorWhereInput[] = [
      eligibilityWhere,
      {
        services: {
          some: matchingServiceWhere,
        },
      },
    ];

    if (options.city) {
      andConditions.push({
        city: { equals: options.city, mode: 'insensitive' },
      });
    }

    if (options.state) {
      andConditions.push({
        state: { equals: options.state, mode: 'insensitive' },
      });
    }

    if (options.query) {
      const q = options.query;
      andConditions.push({
        OR: [
          { businessName: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          {
            services: {
              some: {
                isActive: true,
                category: { isActive: true },
                OR: [
                  { name: { contains: q, mode: 'insensitive' } },
                  { description: { contains: q, mode: 'insensitive' } },
                  {
                    category: {
                      isActive: true,
                      name: { contains: q, mode: 'insensitive' },
                    },
                  },
                ],
              },
            },
          },
        ],
      });
    }

    return prisma.vendor.findMany({
      where: { AND: andConditions },
      select: {
        id: true,
        businessName: true,
        slug: true,
        description: true,
        city: true,
        state: true,
        country: true,
        websiteUrl: true,
        socialLinks: true,
        logoUrl: true,
        coverImageUrl: true,
        phoneVerified: true,
        gstin: true,
        verificationStatus: true,
        verifiedAt: true,
        averageRating: true,
        reviewCount: true,
        reputationScore: true,
        reputationTier: true,
        createdAt: true,
        services: {
          where: buildMatchingServiceWhere(),
          select: {
            id: true,
            name: true,
            description: true,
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
        portfolios: {
          select: {
            id: true,
            _count: {
              select: {
                media: true,
              },
            },
          },
        },
        penalties: {
          where: {
            ...buildActivePenaltyWhere(now),
            penaltyType: VendorPenaltyType.RANKING_PENALTY,
          },
          select: {
            rankingPenalty: true,
          },
        },
      },
    });
  },

  async findEligibleVendorBySlug(slug: string, now: Date = new Date()) {
    return prisma.vendor.findFirst({
      where: {
        slug,
        ...buildPublicVendorEligibilityWhere(now),
      },
      select: {
        id: true,
        businessName: true,
        slug: true,
        description: true,
        city: true,
        state: true,
        country: true,
        websiteUrl: true,
        socialLinks: true,
        logoUrl: true,
        coverImageUrl: true,
        gstin: true,
        verificationStatus: true,
        verifiedAt: true,
        averageRating: true,
        reviewCount: true,
        reputationScore: true,
        reputationTier: true,
        createdAt: true,
        services: {
          where: buildMatchingServiceWhere(),
          orderBy: [{ startingPriceMinor: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            description: true,
            startingPriceMinor: true,
            currency: true,
            pricingDescription: true,
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
        portfolios: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            description: true,
            eventType: true,
            eventDate: true,
            location: true,
            createdAt: true,
            media: {
              orderBy: { displayOrder: 'asc' },
              select: {
                id: true,
                secureUrl: true,
                width: true,
                height: true,
                format: true,
                altText: true,
                displayOrder: true,
              },
            },
          },
        },
      },
    });
  },

  async findEligiblePortfolioById(
    slug: string,
    portfolioId: string,
    now: Date = new Date()
  ) {
    return prisma.portfolio.findFirst({
      where: {
        id: portfolioId,
        vendor: {
          slug,
          ...buildPublicVendorEligibilityWhere(now),
        },
      },
      select: {
        id: true,
        title: true,
        description: true,
        eventType: true,
        eventDate: true,
        location: true,
        createdAt: true,
        updatedAt: true,
        vendor: {
          select: {
            id: true,
            businessName: true,
            slug: true,
          },
        },
        media: {
          orderBy: { displayOrder: 'asc' },
          select: {
            id: true,
            secureUrl: true,
            width: true,
            height: true,
            format: true,
            altText: true,
            displayOrder: true,
          },
        },
      },
    });
  },

  async findSuggestions(query: string, limit: number, now: Date = new Date()) {
    const eligibilityWhere = buildPublicVendorEligibilityWhere(now);

    const [vendors, categories, services] = await Promise.all([
      prisma.vendor.findMany({
        where: {
          ...eligibilityWhere,
          businessName: { contains: query, mode: 'insensitive' },
        },
        select: {
          businessName: true,
          slug: true,
          city: true,
        },
        orderBy: { businessName: 'asc' },
        take: limit,
      }),
      prisma.category.findMany({
        where: {
          isActive: true,
          name: { contains: query, mode: 'insensitive' },
          services: {
            some: {
              isActive: true,
              vendor: eligibilityWhere,
            },
          },
        },
        select: {
          name: true,
          slug: true,
        },
        orderBy: { name: 'asc' },
        take: limit,
      }),
      prisma.service.findMany({
        where: {
          isActive: true,
          category: { isActive: true },
          name: { contains: query, mode: 'insensitive' },
          vendor: eligibilityWhere,
        },
        select: {
          name: true,
          vendor: {
            select: {
              slug: true,
              businessName: true,
            },
          },
        },
        orderBy: { name: 'asc' },
        take: limit,
      }),
    ]);

    return { vendors, categories, services };
  },

  async findEligibleLocations(now: Date = new Date()) {
    return prisma.vendor.groupBy({
      by: ['city', 'state'],
      where: buildPublicVendorEligibilityWhere(now),
      _count: {
        _all: true,
      },
      orderBy: [{ city: 'asc' }, { state: 'asc' }],
    });
  },
};
