import { apiV1 } from "@/lib/api-client";
import type { Vendor } from "@/lib/marketplace-data";

export type CategoryDto = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
};

export type DiscoveryVendorItemDto = {
  id: string;
  businessName: string;
  slug: string;
  description: string;
  city: string;
  state: string;
  country: string;
  websiteUrl?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  verificationStatus: string;
  gstVerified?: boolean;
  verifiedAt?: string | null;
  startingPriceMinor: number;
  currency: string;
  categories: Array<{ id: string; name: string; slug: string }>;
  serviceCount: number;
  portfolioCount: number;
  averageRating: number;
  reviewCount: number;
};

export type DiscoveryListResponse = {
  items: DiscoveryVendorItemDto[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
};

export type PublicVendorServiceDto = {
  id: string;
  name: string;
  description: string;
  startingPriceMinor: number;
  currency: string;
  priceBasis?: string;
  category?: { id: string; name: string; slug: string };
};

export type PublicVendorPortfolioDto = {
  id: string;
  title?: string | null;
  caption?: string | null;
  mediaUrl?: string | null;
  media?: Array<{
    id: string;
    secureUrl: string;
    altText?: string | null;
  }>;
};

export type PublicVendorProfileDto = DiscoveryVendorItemDto & {
  services: PublicVendorServiceDto[];
  portfolios: PublicVendorPortfolioDto[];
};

export type MyVendorProfileDto = {
  id: string;
  businessName: string;
  slug: string;
  description: string;
  contactEmail: string;
  phoneNumber: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  websiteUrl?: string | null;
  gstin?: string | null;
  phoneVerified?: boolean;
  isPublished?: boolean;
  verificationStatus: string;
  operationalStatus?: string;
};

const FALLBACK_COVERS = [
  "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1200&q=80",
];

function formatRupeesFromMinor(amountMinor: number): string {
  const rupees = Math.round(amountMinor / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function mapDiscoveryVendorToCard(item: DiscoveryVendorItemDto): Vendor {
  const cover = item.coverImageUrl || item.logoUrl || FALLBACK_COVERS[0]!;
  const priceRupees = Math.round(item.startingPriceMinor / 100);

  return {
    id: item.slug,
    name: item.businessName,
    category: item.categories[0]?.name || "Event Services",
    location: [item.city, item.state].filter(Boolean).join(", "),
    price: priceRupees,
    rating: item.reviewCount > 0 ? item.averageRating : 0,
    reviewCount: item.reviewCount,
    description: item.description,
    about: item.description,
    cover,
    gallery: [cover, FALLBACK_COVERS[1]!, FALLBACK_COVERS[2]!],
    available: true,
    verified: Boolean(item.gstVerified),
    services: [],
  };
}

export function mapPublicProfileToVendor(profile: PublicVendorProfileDto): Vendor {
  const cover = profile.coverImageUrl || profile.logoUrl || FALLBACK_COVERS[0]!;
  const portfolioUrls = profile.portfolios
    .flatMap((p) => {
      if (Array.isArray(p.media) && p.media.length > 0) {
        return p.media.map((m) => m.secureUrl);
      }
      return p.mediaUrl ? [p.mediaUrl] : [];
    })
    .filter((url): url is string => Boolean(url));
  const uploadedCover = profile.coverImageUrl || profile.logoUrl;
  const gallery = portfolioUrls.length > 0 ? portfolioUrls : uploadedCover ? [uploadedCover] : [];

  return {
    id: profile.slug,
    name: profile.businessName,
    category: profile.categories[0]?.name || "Event Services",
    location: [profile.city, profile.state].filter(Boolean).join(", "),
    price: Math.round(profile.startingPriceMinor / 100),
    rating: profile.reviewCount > 0 ? profile.averageRating : 0,
    reviewCount: profile.reviewCount,
    description: profile.description,
    about: profile.description,
    cover,
    gallery,
    available: true,
    verified: Boolean(profile.gstVerified),
    services: profile.services.map((service) => ({
      name: service.name,
      detail: service.description,
      price: formatRupeesFromMinor(service.startingPriceMinor),
    })),
  };
}

export const marketplaceApi = {
  listCategories() {
    return apiV1<{ categories: CategoryDto[] }>("/categories");
  },

  listVendors(params: {
    q?: string;
    category?: string;
    city?: string;
    maxPriceMinor?: number;
    minRating?: number;
    sort?: string;
    page?: number;
    limit?: number;
  }) {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.category) search.set("category", params.category);
    if (params.city) search.set("city", params.city);
    if (params.maxPriceMinor !== undefined) search.set("maxPrice", String(params.maxPriceMinor));
    if (params.minRating !== undefined) search.set("minRating", String(params.minRating));
    if (params.sort) search.set("sort", params.sort);
    if (params.page) search.set("page", String(params.page));
    if (params.limit) search.set("limit", String(params.limit));

    const qs = search.toString();
    return apiV1<DiscoveryListResponse>(`/vendors${qs ? `?${qs}` : ""}`);
  },

  getVendorProfile(slug: string) {
    return apiV1<PublicVendorProfileDto>(`/vendors/${encodeURIComponent(slug)}`);
  },

  getMyVendorProfile() {
    return apiV1<{ vendor: MyVendorProfileDto }>("/vendors/me");
  },

  updateMyVendorProfile(
    input: Partial<Omit<MyVendorProfileDto, "id" | "slug" | "verificationStatus" | "operationalStatus">>
  ) {
    return apiV1<{ vendor: MyVendorProfileDto }>("/vendors/me", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },

  listMyServices() {
    return apiV1<{ services: Array<{ id: string; name: string; isActive: boolean }> }>("/vendors/me/services");
  },

  createMyService(input: {
    categoryId: string;
    name: string;
    description: string;
    startingPriceMinor: number;
    pricingDescription?: string;
  }) {
    return apiV1<{ service: Record<string, unknown> }>("/vendors/me/services", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateMyService(
    serviceId: string,
    input: {
      categoryId?: string;
      name?: string;
      description?: string;
      startingPriceMinor?: number;
      pricingDescription?: string;
    },
  ) {
    return apiV1<{ service: Record<string, unknown> }>(
      `/vendors/me/services/${encodeURIComponent(serviceId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
    );
  },

  deleteMyService(serviceId: string) {
    return apiV1<{ deleted: boolean }>(
      `/vendors/me/services/${encodeURIComponent(serviceId)}`,
      {
        method: "DELETE",
      },
    );
  },

  publishMyVendorProfile() {
    return apiV1<{ vendor: MyVendorProfileDto }>("/vendors/me/publish", {
      method: "POST",
    });
  },

  uploadCoverImage(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    return apiV1<{ vendor: MyVendorProfileDto }>("/vendors/me/cover", {
      method: "POST",
      body: fd,
    });
  },

  createPortfolioItem(title: string) {
    return apiV1<{ portfolio: { id: string } }>("/vendors/me/portfolio", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
  },

  uploadPortfolioMedia(portfolioId: string, files: File[]) {
    const fd = new FormData();
    for (const file of files) {
      fd.append("files", file);
    }
    return apiV1<Record<string, unknown>>(
      `/vendors/me/portfolio/${encodeURIComponent(portfolioId)}/media`,
      {
        method: "POST",
        body: fd,
      },
    );
  },
};
