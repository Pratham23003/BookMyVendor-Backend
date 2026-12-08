import { ApiError } from '../../utils/ApiError.js';
import { computeVendorRanking } from './discovery.ranking.js';
import {
  discoveryRepository,
  type DiscoveryServiceFilter,
} from './discovery.repository.js';
import type {
  DiscoverVendorsQuery,
  SuggestionsQuery,
} from './discovery.validator.js';

function mergeCategories(query: DiscoverVendorsQuery): string[] | undefined {
  const combined = [...(query.category ?? []), ...(query.categories ?? [])];
  return combined.length > 0 ? Array.from(new Set(combined)) : undefined;
}

function doesServiceMatchFilter(
  service: {
    startingPriceMinor: number;
    category: { id: string; slug: string; name?: string };
  },
  filter: DiscoveryServiceFilter
): boolean {
  if (filter.categories && filter.categories.length > 0) {
    const lowerFilter = filter.categories.map((c) => c.toLowerCase());
    const matchesCategory =
      lowerFilter.includes(service.category.slug.toLowerCase()) ||
      filter.categories.includes(service.category.id) ||
      (service.category.name
        ? lowerFilter.includes(service.category.name.toLowerCase())
        : false);
    if (!matchesCategory) {
      return false;
    }
  }
  if (
    filter.minPrice !== undefined &&
    service.startingPriceMinor < filter.minPrice
  ) {
    return false;
  }
  if (
    filter.maxPrice !== undefined &&
    service.startingPriceMinor > filter.maxPrice
  ) {
    return false;
  }
  return true;
}

export const discoveryService = {
  async listPublicVendors(query: DiscoverVendorsQuery) {
    const keyword = query.q ?? query.search;
    const categories = mergeCategories(query);
    const serviceFilter: DiscoveryServiceFilter = {
      ...(categories ? { categories } : {}),
      ...(query.minPrice !== undefined ? { minPrice: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { maxPrice: query.maxPrice } : {}),
    };

    const vendors = await discoveryRepository.findEligibleVendors({
      ...(keyword ? { query: keyword } : {}),
      ...(query.city ? { city: query.city } : {}),
      ...(query.state ? { state: query.state } : {}),
      serviceFilter,
    });

    const filteredVendors =
      query.minRating !== undefined
        ? vendors.filter((v) => v.averageRating >= query.minRating!)
        : vendors;

    const enriched = filteredVendors.map((vendor) => {
      const matchingServices = vendor.services.filter((service) =>
        doesServiceMatchFilter(service, serviceFilter)
      );
      const relevantServices =
        matchingServices.length > 0 ? matchingServices : vendor.services;

      const startingPriceMinor = Math.min(
        ...relevantServices.map((s) => s.startingPriceMinor)
      );

      const categoryMap = new Map<
        string,
        { id: string; name: string; slug: string }
      >();
      for (const service of vendor.services) {
        categoryMap.set(service.category.id, service.category);
      }

      const activeRankingPenalty = vendor.penalties.reduce(
        (sum, p) => sum + p.rankingPenalty,
        0
      );

      const ranking = computeVendorRanking(
        {
          businessName: vendor.businessName,
          description: vendor.description,
          logoUrl: vendor.logoUrl,
          coverImageUrl: vendor.coverImageUrl,
          websiteUrl: vendor.websiteUrl,
          socialLinks: vendor.socialLinks,
          phoneVerified: vendor.phoneVerified,
          services: vendor.services,
          portfolios: vendor.portfolios,
          activeRankingPenalty,
          reputationScore: vendor.reputationScore,
        },
        keyword
      );

      return {
        item: {
          id: vendor.id,
          businessName: vendor.businessName,
          slug: vendor.slug,
          description: vendor.description,
          city: vendor.city,
          state: vendor.state,
          country: vendor.country,
          websiteUrl: vendor.websiteUrl,
          socialLinks: vendor.socialLinks,
          logoUrl: vendor.logoUrl,
          coverImageUrl: vendor.coverImageUrl,
          verificationStatus: vendor.verificationStatus,
          gstVerified: Boolean(vendor.gstin),
          verifiedAt: vendor.verifiedAt,
          startingPriceMinor,
          currency: relevantServices[0]?.currency ?? 'INR',
          categories: Array.from(categoryMap.values()),
          serviceCount: vendor.services.length,
          portfolioCount: vendor.portfolios.length,
          averageRating: vendor.averageRating,
          reviewCount: vendor.reviewCount,
          reputationScore: vendor.reputationScore,
          reputationTier: vendor.reputationTier,
        },
        rankingScore: ranking.totalScore,
        createdAt: vendor.createdAt,
      };
    });

    enriched.sort((a, b) => {
      switch (query.sort) {
        case 'price_asc':
          return (
            a.item.startingPriceMinor - b.item.startingPriceMinor ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'price_desc':
          return (
            b.item.startingPriceMinor - a.item.startingPriceMinor ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'name_asc':
          return (
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'name_desc':
          return (
            b.item.businessName.localeCompare(a.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'top_rated':
          return (
            b.item.averageRating - a.item.averageRating ||
            b.item.reviewCount - a.item.reviewCount ||
            b.item.reputationScore - a.item.reputationScore ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'most_reviewed':
          return (
            b.item.reviewCount - a.item.reviewCount ||
            b.item.averageRating - a.item.averageRating ||
            b.item.reputationScore - a.item.reputationScore ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        case 'newest': {
          const aTime = (a.item.verifiedAt ?? a.createdAt).getTime();
          const bTime = (b.item.verifiedAt ?? b.createdAt).getTime();
          return (
            bTime - aTime ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
        }
        case 'recommended':
        default:
          return (
            b.rankingScore - a.rankingScore ||
            a.item.businessName.localeCompare(b.item.businessName) ||
            a.item.id.localeCompare(b.item.id)
          );
      }
    });

    const totalItems = enriched.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    const offset = (query.page - 1) * query.limit;
    const items = enriched.slice(offset, offset + query.limit).map((e) => e.item);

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

  async getSuggestions(query: SuggestionsQuery) {
    const { vendors, categories, services } =
      await discoveryRepository.findSuggestions(query.q, query.limit);

    const suggestions: Array<{
      type: 'vendor' | 'category' | 'service';
      label: string;
      slug?: string;
      meta?: string;
    }> = [];

    for (const v of vendors) {
      suggestions.push({
        type: 'vendor',
        label: v.businessName,
        slug: v.slug,
        meta: v.city,
      });
    }
    for (const c of categories) {
      suggestions.push({
        type: 'category',
        label: c.name,
        slug: c.slug,
      });
    }
    for (const s of services) {
      suggestions.push({
        type: 'service',
        label: s.name,
        slug: s.vendor.slug,
        meta: s.vendor.businessName,
      });
    }

    return suggestions.slice(0, query.limit);
  },

  async getLocations() {
    const rows = await discoveryRepository.findEligibleLocations();
    return rows
      .map((row) => ({
        city: row.city,
        state: row.state,
        vendorCount: row._count._all,
      }))
      .sort(
        (a, b) =>
          b.vendorCount - a.vendorCount ||
          a.city.localeCompare(b.city) ||
          a.state.localeCompare(b.state)
      );
  },

  async getPublicVendorProfile(slug: string) {
    const vendor = await discoveryRepository.findEligibleVendorBySlug(slug);
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }

    const categoryMap = new Map<
      string,
      { id: string; name: string; slug: string }
    >();
    for (const service of vendor.services) {
      categoryMap.set(service.category.id, service.category);
    }

    const startingPriceMinor = Math.min(
      ...vendor.services.map((s) => s.startingPriceMinor)
    );

    return {
      id: vendor.id,
      businessName: vendor.businessName,
      slug: vendor.slug,
      description: vendor.description,
      city: vendor.city,
      state: vendor.state,
      country: vendor.country,
      websiteUrl: vendor.websiteUrl,
      socialLinks: vendor.socialLinks,
      logoUrl: vendor.logoUrl,
      coverImageUrl: vendor.coverImageUrl,
      verificationStatus: vendor.verificationStatus,
      gstVerified: Boolean(vendor.gstin),
      verifiedAt: vendor.verifiedAt,
      averageRating: vendor.averageRating,
      reviewCount: vendor.reviewCount,
      reputationScore: vendor.reputationScore,
      reputationTier: vendor.reputationTier,
      startingPriceMinor,
      currency: vendor.services[0]?.currency ?? 'INR',
      categories: Array.from(categoryMap.values()),
      services: vendor.services,
      portfolios: vendor.portfolios,
    };
  },

  async getPublicVendorServices(slug: string) {
    const vendor = await discoveryRepository.findEligibleVendorBySlug(slug);
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }
    return vendor.services;
  },

  async getPublicVendorPortfolios(slug: string) {
    const vendor = await discoveryRepository.findEligibleVendorBySlug(slug);
    if (!vendor) {
      throw ApiError.notFound('Vendor not found');
    }
    return vendor.portfolios;
  },

  async getPublicVendorPortfolioById(slug: string, portfolioId: string) {
    const portfolio = await discoveryRepository.findEligiblePortfolioById(
      slug,
      portfolioId
    );
    if (!portfolio) {
      throw ApiError.notFound('Portfolio item not found');
    }
    return portfolio;
  },
};
