export const vendorCategories = [
  "Photography",
  "Videography",
  "Catering",
  "Decoration",
  "Makeup artists",
  "DJs & music",
  "Event planners",
  "Florists",
  "Mehndi artists",
  "Lighting & sound",
] as const;

export type Vendor = {
  id: string;
  name: string;
  category: string;
  location: string;
  price: number;
  rating: number;
  reviewCount: number;
  description: string;
  about: string;
  cover: string;
  gallery: string[];
  available: boolean;
  verified?: boolean;
  services: { name: string; price: string; detail: string }[];
};

export const vendors: Vendor[] = [];

export type VendorSort = "popular" | "rating" | "price-low" | "price-high";

export type VendorFilters = {
  query?: string;
  location?: string;
  category?: string;
  maxPrice?: number;
  minRating?: number;
  availableOnly?: boolean;
  sortBy?: VendorSort;
};

export function filterVendors(list: Vendor[], filters: VendorFilters = {}) {
  const query = filters.query?.trim().toLocaleLowerCase() ?? "";
  const location = filters.location?.trim().toLocaleLowerCase() ?? "";

  return list
    .filter((vendor) => {
      const matchesQuery =
        !query ||
        vendor.name.toLocaleLowerCase().includes(query) ||
        vendor.category.toLocaleLowerCase().includes(query) ||
        vendor.description.toLocaleLowerCase().includes(query);
      const matchesLocation = !location || vendor.location.toLocaleLowerCase().includes(location);
      const matchesCategory = !filters.category || filters.category === "All services" || vendor.category === filters.category;
      const matchesPrice = filters.maxPrice === undefined || vendor.price <= filters.maxPrice;
      const matchesRating = filters.minRating === undefined || vendor.rating >= filters.minRating;
      const matchesAvailability = !filters.availableOnly || vendor.available;

      return matchesQuery && matchesLocation && matchesCategory && matchesPrice && matchesRating && matchesAvailability;
    })
    .sort((a, b) => {
      switch (filters.sortBy) {
        case "rating":
          return b.rating - a.rating;
        case "price-low":
          return a.price - b.price;
        case "price-high":
          return b.price - a.price;
        default:
          return b.reviewCount - a.reviewCount;
      }
    });
}

export function formatRupees(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function hasVendorRating(rating: number, reviewCount: number) {
  return reviewCount > 0 && rating > 0;
}

export function formatVendorRating(rating: number, reviewCount: number) {
  return hasVendorRating(rating, reviewCount) ? rating.toFixed(1) : "No rating";
}