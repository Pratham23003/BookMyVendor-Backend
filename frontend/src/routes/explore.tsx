import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { BadgeCheck, CalendarDays, MapPin, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SiteFooter, SiteHeader, VendorCard } from "@/components/marketplace/shared";
import { mapDiscoveryVendorToCard, marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees, vendorCategories, type VendorSort } from "@/lib/marketplace-data";

const searchSchema = z.object({
  q: z.string().optional(),
  location: z.string().optional(),
  date: z.string().optional(),
});

export const Route = createFileRoute("/explore")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Explore event vendors | BookMyVendor" },
      { name: "description", content: "Search and compare event professionals by service, city, price, rating and availability." },
      { property: "og:title", content: "Explore event vendors | BookMyVendor" },
      { property: "og:description", content: "Search and compare event professionals by service, city, price, rating and availability." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExplorePage,
});

function ExplorePage() {
  const search = Route.useSearch();
  const [query, setQuery] = useState(search.q ?? "");
  const [location, setLocation] = useState(search.location ?? "");
  const [eventDate, setEventDate] = useState(search.date ?? "");
  const [category, setCategory] = useState("All services");
  const [maxPrice, setMaxPrice] = useState(200000);
  const [minRating, setMinRating] = useState<number | undefined>();
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<VendorSort>("popular");

  const sortMap: Record<VendorSort, string> = {
    popular: "recommended",
    rating: "top_rated",
    "price-low": "price_asc",
    "price-high": "price_desc",
  };
  const categorySlugMap: Record<string, string> = {
    Photography: "photography",
    Videography: "videography",
    Catering: "catering",
    Decoration: "decoration",
    "Makeup artists": "makeup-and-beauty",
    "DJs & music": "dj-and-music",
    "Event planners": "event-planning",
    Florists: "floristry",
    "Mehndi artists": "makeup-and-beauty",
    "Lighting & sound": "dj-and-music",
  };

  const vendorsQuery = useQuery({
    queryKey: ["vendors", "explore", { query, location, category, maxPrice, minRating, sortBy }],
    queryFn: () =>
      marketplaceApi.listVendors({
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(location.trim() ? { city: location.trim() } : {}),
        ...(category !== "All services" ? { category: categorySlugMap[category] ?? category } : {}),
        ...(maxPrice < 200000 ? { maxPriceMinor: maxPrice * 100 } : {}),
        ...(minRating !== undefined ? { minRating } : {}),
        sort: sortMap[sortBy],
        limit: 24,
      }),
    retry: false,
  });

  const liveResults = (vendorsQuery.data?.items ?? []).map(mapDiscoveryVendorToCard);
  const results = availableOnly ? liveResults.filter((v) => v.available) : liveResults;

  const hasFilters = Boolean(
    query || location || eventDate || category !== "All services" || maxPrice < 200000 || minRating || availableOnly,
  );
  const availableCount = results.filter((v) => v.available).length;

  function clearFilters() {
    setQuery("");
    setLocation("");
    setEventDate("");
    setCategory("All services");
    setMaxPrice(200000);
    setMinRating(undefined);
    setAvailableOnly(false);
    setSortBy("popular");
  }

  return (
    <div>
      <SiteHeader />
      <main className="min-h-screen bg-background">
        <section className="border-b border-border bg-secondary/55">
          <div className="mx-auto max-w-[1440px] px-5 py-9 sm:px-8 lg:px-12 lg:py-11">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                  <Sparkles className="size-3.5" /> Curated Marketplace Directory
                </p>
                <h1 className="mt-2 font-serif text-4xl font-medium sm:text-5xl">Find your people.</h1>
                <p className="mt-2.5 text-sm leading-6 text-muted-foreground sm:text-base">
                  Browse verified event professionals across photography, catering, decor and planning—filter by budget, city and ratings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 border border-border bg-card px-3 py-2 font-medium text-foreground">
                  <BadgeCheck className="size-4 text-olive" /> {results.length} Verified Profiles
                </span>
                <span className="inline-flex items-center gap-1.5 border border-border bg-card px-3 py-2 font-medium text-foreground">
                  <span className="size-2 rounded-full bg-success" /> {availableCount} Ready for Enquiries
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {["All services", ...vendorCategories].map((item) => {
                const active = category === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    aria-pressed={active}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                      active
                        ? "border-foreground bg-foreground text-background shadow-sm"
                        : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          <div className="grid gap-8 lg:grid-cols-[270px_minmax(0,1fr)]">
            <aside className="space-y-6 border border-border bg-card p-5 lg:sticky lg:top-24 lg:self-start">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
                  <SlidersHorizontal className="size-4 text-primary" /> Filters
                </h2>
                {hasFilters && (
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-primary" onClick={clearFilters}>
                    Reset <X className="ml-1 size-3.5" />
                  </Button>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="vendor-query">Service or vendor</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="vendor-query"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Photographer, studio name…"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="vendor-location">Location</Label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="vendor-location"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder="City or state"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="vendor-date">Event date</Label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="vendor-date"
                    type="date"
                    value={eventDate}
                    onChange={(event) => setEventDate(event.target.value)}
                    className="pl-9 pr-2"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Service category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger aria-label="Service category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All services">All services</SelectItem>
                    {vendorCategories.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="price-range">Maximum starting price</Label>
                  <span className="text-xs font-semibold text-primary">
                    {maxPrice >= 200000 ? "Any" : formatRupees(maxPrice)}
                  </span>
                </div>
                <input
                  id="price-range"
                  type="range"
                  min="10000"
                  max="200000"
                  step="5000"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(Number(event.target.value))}
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>₹10,000</span>
                  <span>₹2,00,000+</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-medium">Minimum rating</p>
                <div className="grid gap-1.5">
                  {[4.8, 4.5, 4.0].map((ratingValue) => {
                    const active = minRating === ratingValue;
                    return (
                      <Button
                        key={ratingValue}
                        type="button"
                        variant="outline"
                        size="sm"
                        className={`h-8 w-full justify-start transition-colors ${
                          active ? "border-foreground bg-foreground text-background hover:bg-foreground/95 hover:text-background" : ""
                        }`}
                        aria-pressed={active}
                        onClick={() => setMinRating((value) => (value === ratingValue ? undefined : ratingValue))}
                      >
                        ★ &nbsp; {ratingValue.toFixed(1)} and above
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2.5 border-t border-border pt-4">
                <Checkbox
                  id="available-only"
                  checked={availableOnly}
                  onCheckedChange={(checked) => setAvailableOnly(checked === true)}
                />
                <Label htmlFor="available-only" className="cursor-pointer text-sm font-normal">
                  Available for enquiries
                </Label>
              </div>
            </aside>

            <div className="min-w-0">
              <div className="mb-5 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    Showing {results.length} {results.length === 1 ? "professional" : "professionals"}
                  </p>
                  {eventDate && (
                    <button
                      type="button"
                      onClick={() => setEventDate("")}
                      className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs text-foreground hover:bg-muted"
                    >
                      Date: {eventDate} <X className="size-3" />
                    </button>
                  )}
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs text-foreground hover:bg-muted"
                    >
                      “{query}” <X className="size-3" />
                    </button>
                  )}
                  {location && (
                    <button
                      type="button"
                      onClick={() => setLocation("")}
                      className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs text-foreground hover:bg-muted"
                    >
                      {location} <X className="size-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Label className="shrink-0 text-xs text-muted-foreground" htmlFor="sort-vendors">
                    Sort by
                  </Label>
                  <Select value={sortBy} onValueChange={(value) => setSortBy(value as VendorSort)}>
                    <SelectTrigger id="sort-vendors" className="w-[175px] bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="popular">Most popular</SelectItem>
                      <SelectItem value="rating">Top rated</SelectItem>
                      <SelectItem value="price-low">Price: low to high</SelectItem>
                      <SelectItem value="price-high">Price: high to low</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {vendorsQuery.isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div key={index} className="h-[360px] animate-pulse border border-border bg-card" />
                  ))}
                </div>
              ) : vendorsQuery.isError ? (
                <div className="border border-dashed border-border bg-card px-6 py-16 text-center">
                  <h2 className="font-serif text-2xl">Unable to load vendors right now.</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Please make sure the backend server is reachable and try again.
                  </p>
                  <Button variant="outline" className="mt-5" onClick={() => void vendorsQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              ) : results.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {results.map((vendor) => (
                    <VendorCard key={vendor.id} vendor={vendor} />
                  ))}
                </div>
              ) : (
                <div className="border border-dashed border-border bg-card px-6 py-16 text-center">
                  <h2 className="font-serif text-2xl">No one matches these filters yet.</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Try widening your price limit, switching categories or searching another city.
                  </p>
                  <Button variant="outline" className="mt-5" onClick={clearFilters}>
                    Clear all filters
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
