import photographyCover from "@/assets/vendor-photography.jpg";
import cateringCover from "@/assets/vendor-catering.jpg";
import decorCover from "@/assets/vendor-decor.jpg";
import musicCover from "@/assets/vendor-music.jpg";
import makeupCover from "@/assets/vendor-makeup.jpg";
import lightingCover from "@/assets/vendor-lighting.jpg";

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
  services: { name: string; price: string; detail: string }[];
};

export const vendors: Vendor[] = [
  {
    id: "the-wed-story",
    name: "The Wed Story",
    category: "Photography",
    location: "Mumbai, Maharashtra",
    price: 48000,
    rating: 4.9,
    reviewCount: 128,
    description: "Honest, artful photographs that let you feel the day all over again.",
    about:
      "We are a small team of photographers who care about the in-between moments as much as the grand ones. From the first family portrait to the last dance, we document your celebration with warmth, patience and a considered eye.",
    cover: photographyCover,
    gallery: [photographyCover, decorCover, cateringCover],
    available: true,
    services: [
      { name: "Wedding day story", price: "From ₹48,000", detail: "One lead photographer, full-day coverage" },
      { name: "Two-day celebration", price: "From ₹82,000", detail: "Two photographers across your events" },
      { name: "Intimate portraits", price: "From ₹18,000", detail: "A relaxed, one-hour portrait session" },
    ],
  },
  {
    id: "saffron-and-sage",
    name: "Saffron & Sage",
    category: "Catering",
    location: "Pune, Maharashtra",
    price: 1200,
    rating: 4.8,
    reviewCount: 86,
    description: "Thoughtful menus, generous tables and food worth gathering for.",
    about:
      "Our kitchen brings regional ingredients and family recipes together in a fresh, generous way. We love building menus around the people and traditions at the heart of your occasion.",
    cover: cateringCover,
    gallery: [cateringCover, decorCover, photographyCover],
    available: true,
    services: [
      { name: "Celebration menu", price: "From ₹1,200 / guest", detail: "A seasonal, four-course menu" },
      { name: "Garden lunch", price: "From ₹950 / guest", detail: "A relaxed lunch with family-style service" },
    ],
  },
  {
    id: "petals-and-promise",
    name: "Petals & Promise",
    category: "Decoration",
    location: "Jaipur, Rajasthan",
    price: 65000,
    rating: 5.0,
    reviewCount: 64,
    description: "Florals and spaces that feel like they were made just for you.",
    about:
      "We design quietly memorable spaces, shaped by your story and the season. Expect considered florals, beautiful textures, and a team that takes care of every last detail on the day.",
    cover: decorCover,
    gallery: [decorCover, photographyCover, cateringCover],
    available: true,
    services: [
      { name: "Ceremony florals", price: "From ₹65,000", detail: "A bespoke ceremony installation" },
      { name: "Full celebration styling", price: "From ₹1,35,000", detail: "Concept, florals and tablescape styling" },
    ],
  },
  {
    id: "olive-and-oak-events",
    name: "Olive & Oak Events",
    category: "Event planners",
    location: "Bengaluru, Karnataka",
    price: 85000,
    rating: 4.9,
    reviewCount: 42,
    description: "Calm, thoughtful planning for celebrations that feel like you.",
    about:
      "From your first venue visit to the final toast, we bring calm thinking and warm hospitality to the planning process. Our team builds every celebration around the people who make it yours.",
    cover: lightingCover,
    gallery: [lightingCover, decorCover, cateringCover],
    available: false,
    services: [
      { name: "Full-service planning", price: "From ₹85,000", detail: "Planning, vendor coordination and on-site direction" },
      { name: "Wedding-week support", price: "From ₹42,000", detail: "A dedicated team for your final week" },
    ],
  },
  {
    id: "strings-and-soul",
    name: "Strings & Soul",
    category: "DJs & music",
    location: "Mumbai, Maharashtra",
    price: 35000,
    rating: 4.7,
    reviewCount: 51,
    description: "Live strings, thoughtful playlists and a dance floor with a pulse.",
    about:
      "We pair live musicians with a DJ set that moves with your guests. Our work spans intimate ceremonies, lively sangeets and the kind of dance floors nobody wants to leave.",
    cover: musicCover,
    gallery: [musicCover, lightingCover, photographyCover],
    available: true,
    services: [
      { name: "Live ceremony set", price: "From ₹35,000", detail: "A three-piece ensemble for your ceremony" },
      { name: "Sangeet & reception", price: "From ₹58,000", detail: "Live set, DJ and sound equipment" },
    ],
  },
  {
    id: "henna-by-amara",
    name: "Amara Bridal Studio",
    category: "Makeup artists",
    location: "Delhi, NCR",
    price: 18000,
    rating: 4.8,
    reviewCount: 73,
    description: "Soft-glam bridal artistry, tailored with luminous natural skin finishes.",
    about:
      "Amara creates timeless bridal looks inspired by your attire and celebration lighting. Every appointment begins with a consultation so you feel effortlessly yourself.",
    cover: makeupCover,
    gallery: [makeupCover, decorCover, photographyCover],
    available: true,
    services: [
      { name: "Bridal makeup & hair", price: "From ₹18,000", detail: "Full bridal styling with trial consultation" },
      { name: "Family & party glam", price: "From ₹12,000", detail: "Two-hour studio session for celebration guests" },
    ],
  },
];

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