import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { MapPin, Search, SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchPanel, SiteFooter, SiteHeader, VendorCard } from "@/components/marketplace/shared";
import { filterVendors, formatRupees, vendorCategories, vendors, type VendorSort } from "@/lib/marketplace-data";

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
  const [category, setCategory] = useState("All services");
  const [maxPrice, setMaxPrice] = useState(200000);
  const [minRating, setMinRating] = useState<number | undefined>();
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<VendorSort>("popular");

  const results = filterVendors(vendors, { query, location, category, maxPrice, minRating, availableOnly, sortBy });
  const hasFilters = Boolean(query || location || category !== "All services" || maxPrice < 200000 || minRating || availableOnly);

  function clearFilters() {
    setQuery("");
    setLocation("");
    setCategory("All services");
    setMaxPrice(200000);
    setMinRating(undefined);
    setAvailableOnly(false);
    setSortBy("popular");
  }

  return (
    <div>
      <SiteHeader />
      <main className="min-h-screen">
        <section className="border-b border-border bg-secondary/55">
          <div className="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 lg:px-12 lg:py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">The marketplace</p>
            <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div><h1 className="font-serif text-4xl font-medium sm:text-5xl">Find your people.</h1><p className="mt-2 text-sm text-muted-foreground">Explore professionals and compare the work that feels right.</p></div>
              <div className="w-full md:max-w-[570px]"><SearchPanel className="gap-3 shadow-none lg:grid-cols-[1.15fr_0.85fr_auto]" /></div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          <div className="grid gap-8 lg:grid-cols-[245px_minmax(0,1fr)]">
            <aside className="space-y-6 border-b border-border pb-6 lg:border-b-0 lg:border-r lg:pr-7">
              <div className="flex items-center justify-between"><h2 className="inline-flex items-center gap-2 font-semibold"><SlidersHorizontal className="size-4" /> Filters</h2>{hasFilters && <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={clearFilters}>Clear all <X className="size-3.5" /></Button>}</div>
              <div className="space-y-2">
                <Label htmlFor="vendor-query">Service or vendor</Label>
                <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="vendor-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Photographer, business name…" className="pl-9" /></div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="vendor-location">Location</Label>
                <div className="relative"><MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="vendor-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City or state" className="pl-9" /></div>
              </div>
              <div className="space-y-2">
                <Label>Service category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger aria-label="Service category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All services">All services</SelectItem>
                    {vendorCategories.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between"><Label htmlFor="price-range">Maximum starting price</Label><span className="text-xs font-semibold text-primary">{maxPrice >= 200000 ? "Any" : formatRupees(maxPrice)}</span></div>
                <input id="price-range" type="range" min="10000" max="200000" step="5000" value={maxPrice} onChange={(event) => setMaxPrice(Number(event.target.value))} className="w-full accent-primary" />
                <div className="flex justify-between text-[11px] text-muted-foreground"><span>₹10,000</span><span>₹2,00,000+</span></div>
              </div>
              <div className="space-y-3">
                <p className="text-sm font-medium">Rating</p>
                <Button type="button" variant={minRating ? "secondary" : "outline"} className="h-9 w-full justify-start" aria-pressed={Boolean(minRating)} onClick={() => setMinRating((value) => value ? undefined : 4.8)}>★ &nbsp; 4.8 and up</Button>
              </div>
              <div className="flex items-center gap-2.5">
                <Checkbox id="available-only" checked={availableOnly} onCheckedChange={(checked) => setAvailableOnly(checked === true)} />
                <Label htmlFor="available-only" className="cursor-pointer text-sm font-normal">Available for enquiries</Label>
              </div>
            </aside>

            <div className="min-w-0">
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="text-sm font-semibold">{results.length} professionals</p>{search.date && <p className="mt-1 text-xs text-muted-foreground">Event date: {search.date}</p>}</div>
                <div className="flex items-center gap-2"><Label className="shrink-0 text-xs text-muted-foreground" htmlFor="sort-vendors">Sort by</Label><Select value={sortBy} onValueChange={(value) => setSortBy(value as VendorSort)}><SelectTrigger id="sort-vendors" className="w-[170px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="popular">Most popular</SelectItem><SelectItem value="rating">Top rated</SelectItem><SelectItem value="price-low">Price: low to high</SelectItem><SelectItem value="price-high">Price: high to low</SelectItem></SelectContent></Select></div>
              </div>
              {results.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{results.map((vendor) => <VendorCard key={vendor.id} vendor={vendor} />)}</div>
              ) : (
                <div className="border border-dashed border-border bg-card px-6 py-16 text-center">
                  <h2 className="font-serif text-2xl">No one by that name just yet.</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Try a different city, service or price range.</p>
                  <Button variant="outline" className="mt-5" onClick={clearFilters}>Clear filters</Button>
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