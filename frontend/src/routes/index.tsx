import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, BadgeCheck, Compass, FileCheck2, MessageCircle, Quote, Sparkles, Star } from "lucide-react";

import eventTeamHero from "@/assets/event-team-hero.jpg";
import heroVideo from "@/assets/hero-reception.mp4";
import { Button } from "@/components/ui/button";
import { SearchPanel, SiteFooter, SiteHeader, TrustNote, VendorCard } from "@/components/marketplace/shared";
import { useSession } from "@/hooks/use-session";
import { mapDiscoveryVendorToCard, marketplaceApi } from "@/lib/marketplace-api";
import { formatVendorRating, hasVendorRating, vendorCategories } from "@/lib/marketplace-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "BookMyVendor | Find the right people for your perfect event" },
      { name: "description", content: "Discover talented event professionals, explore their work and bring your vision to life with BookMyVendor." },
      { property: "og:title", content: "BookMyVendor | Find the right people for your perfect event" },
      { property: "og:description", content: "Discover talented event professionals, explore their work and bring your vision to life with BookMyVendor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { user, loading } = useSession();
  const featuredQuery = useQuery({
    queryKey: ["vendors", "home-featured"],
    queryFn: () => marketplaceApi.listVendors({ limit: 6 }),
    retry: false,
  });
  const liveVendors = featuredQuery.data?.items.map(mapDiscoveryVendorToCard) ?? [];
  const featuredVendors = liveVendors;
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="relative isolate min-h-[570px] overflow-hidden border-b border-border bg-black sm:min-h-[620px]" style={{ backgroundImage: `url(${eventTeamHero})`, backgroundSize: "cover", backgroundPosition: "center 42%" }}>
          <video
            src={heroVideo}
            poster={eventTeamHero}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
            className="hero-video pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/55 to-black/15" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/30 via-transparent to-black/10" />
          <div className="mx-auto flex min-h-[570px] max-w-[1440px] items-center px-5 pb-12 pt-14 sm:min-h-[620px] sm:px-8 lg:px-12">
            <div className="max-w-[570px] py-8">
              <span className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary"><Sparkles className="size-4" /> A marketplace for meaningful moments</span>
              <h1 className="max-w-[540px] font-serif text-5xl font-medium leading-[1.06] text-white sm:text-6xl">Find the right people for your perfect event.</h1>
              <p className="mt-5 max-w-[450px] text-base leading-7 text-white/85 sm:text-lg">Discover talented event professionals, explore their work and bring your vision to life.</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button size="lg" className="h-12 px-6" asChild><Link to="/explore">Explore vendors <ArrowRight className="size-4" /></Link></Button>
                {!loading && !user && (
                  <Button size="lg" variant="outline" className="h-12 px-6 bg-card/85" asChild><Link to="/join/vendor">Become a vendor</Link></Button>
                )}
              </div>
              <div className="mt-6"><TrustNote light /></div>
            </div>
          </div>

          <div className="absolute right-[4.5%] top-1/2 hidden w-[348px] -translate-y-1/2 rounded-2xl border border-white/15 bg-[#161210]/60 p-4 text-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.65)] backdrop-blur-xl lg:block">
            <div className="flex items-center justify-between border-b border-white/10 px-1.5 pb-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
                  <BadgeCheck className="size-3.5 text-accent" /> Verified Vendors
                </p>
                <p className="mt-0.5 font-serif text-base font-medium text-white">Curated for your celebration</p>
              </div>
              <Link
                to="/explore"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/20 hover:text-white"
              >
                All <ArrowUpRight className="size-3" />
              </Link>
            </div>
            <div className="mt-2 space-y-1">
              {featuredQuery.isLoading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-14 animate-pulse rounded-xl bg-white/10" />
                ))
              ) : featuredVendors.filter((vendor) => vendor.available).length > 0 ? (
                featuredVendors
                  .filter((vendor) => vendor.available)
                  .slice(0, 4)
                  .map((vendor) => (
                    <Link
                      key={vendor.id}
                      to="/vendors/$vendorId"
                      params={{ vendorId: vendor.id }}
                      className="group flex items-center gap-3 rounded-xl p-2 transition-all duration-200 hover:bg-white/10"
                    >
                      <img
                        src={vendor.cover}
                        alt={vendor.name}
                        className="size-11 shrink-0 rounded-lg object-cover ring-1 ring-white/15 transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-[15px] font-medium leading-tight text-white">
                          {vendor.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] text-white/65">
                          {vendor.category} · {vendor.location.split(",")[0]}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white">
                          <Star className={`size-3 ${hasVendorRating(vendor.rating, vendor.reviewCount) ? "fill-accent text-accent" : "text-white/50"}`} />
                          {formatVendorRating(vendor.rating, vendor.reviewCount)}
                        </span>
                        <ArrowUpRight className="size-3.5 text-white/40 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
                      </div>
                    </Link>
                  ))
              ) : (
                <p className="px-2 py-4 text-xs text-white/70">
                  Browse verified event professionals in Explore.
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="relative z-10 mx-auto -mt-2 max-w-[1360px] px-5 sm:px-8 lg:-mt-8 lg:px-12">
          <SearchPanel />
        </div>

        <section className="mx-auto max-w-[1440px] px-5 pb-8 pt-12 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Start with what you need</p><h2 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Find your kind of wonderful.</h2></div>
            <Link to="/explore" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">All vendors <ArrowRight className="size-4" /></Link>
          </div>
          <VendorCategoryOptions />
        </section>

        <section className="border-b border-border bg-secondary/45">
          <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12 lg:py-16">
            <div className="mb-8 flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">A few good finds</p><h2 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">People who make it feel personal.</h2></div>
              <Button variant="outline" className="bg-card" asChild><Link to="/explore">Explore the marketplace <ArrowRight className="size-4" /></Link></Button>
            </div>
            {featuredQuery.isLoading ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-[360px] animate-pulse border border-border bg-card" />
                ))}
              </div>
            ) : featuredVendors.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {featuredVendors.slice(0, 3).map((vendor) => <VendorCard key={vendor.id} vendor={vendor} />)}
              </div>
            ) : (
              <div className="border border-dashed border-border bg-card px-6 py-12 text-center">
                <p className="font-serif text-xl text-foreground">Verified vendors will appear here once published.</p>
                <Button variant="outline" className="mt-4" asChild>
                  <Link to="/explore">Browse Explore</Link>
                </Button>
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.78fr_1.22fr] lg:items-center lg:px-12 lg:py-20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Made for people, not plans</p>
            <h2 className="mt-2 max-w-md font-serif text-3xl font-medium sm:text-4xl">A little more ease in every step.</h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">Tell a vendor what you have in mind. Talk through the details, review a quote and decide together—without building an event plan first.</p>
            <Button className="mt-6" variant="outline" asChild><Link to="/how-it-works">See how it works <ArrowRight className="size-4" /></Link></Button>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              {
                number: "01",
                icon: Compass,
                tag: "Discover",
                title: "Explore",
                text: "Browse verified portfolios, real pricing and styles that match your vision.",
              },
              {
                number: "02",
                icon: MessageCircle,
                tag: "Discuss",
                title: "Connect",
                text: "Message professionals directly to share dates, expectations and custom needs.",
              },
              {
                number: "03",
                icon: FileCheck2,
                tag: "Confirm",
                title: "Decide",
                text: "Review a clear, itemized quotation with 48-hour validity before you book.",
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="group relative overflow-hidden rounded-xl border border-border bg-card p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-marketplace"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      {step.number} · {step.tag}
                    </span>
                    <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-primary transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="size-4" />
                    </span>
                  </div>
                  <h3 className="mt-5 font-serif text-2xl font-medium text-foreground">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 h-[3px] w-full origin-left scale-x-0 bg-primary transition-transform duration-300 group-hover:scale-x-100"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {!loading && !user && (
          <section className="border-y border-border bg-primary px-5 py-12 text-primary-foreground sm:px-8 lg:px-12">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary-foreground/75">For the people behind the magic</p><h2 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Your next client is looking for you.</h2></div>
              <Button variant="secondary" size="lg" className="h-12" asChild><Link to="/join/vendor">Showcase your work <ArrowRight className="size-4" /></Link></Button>
            </div>
          </section>
        )}
        <div className="sr-only"><Quote /></div>
      </main>
      <SiteFooter />
    </div>
  );
}

function VendorCategoryOptions() {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0 });
  const frameRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  useEffect(() => {
    const updateIndicator = () => {
      const frame = frameRef.current;
      const option = hoveredIndex === null ? null : optionRefs.current[hoveredIndex];
      if (!frame || !option) {
        setIndicator((current) => ({ ...current, width: 0 }));
        return;
      }
      const frameBounds = frame.getBoundingClientRect();
      const optionBounds = option.getBoundingClientRect();
      setIndicator({
        left: optionBounds.left - frameBounds.left,
        top: optionBounds.bottom - frameBounds.top - 2,
        width: optionBounds.width,
      });
    };

    updateIndicator();
    const track = trackRef.current;
    track?.addEventListener("scroll", updateIndicator);
    window.addEventListener("resize", updateIndicator);
    return () => {
      track?.removeEventListener("scroll", updateIndicator);
      window.removeEventListener("resize", updateIndicator);
    };
  }, [hoveredIndex]);

  return (
    <div ref={frameRef} className="relative mt-6">
      <div
        ref={trackRef}
        className="flex gap-2 overflow-x-auto pb-2"
        onMouseLeave={() => setHoveredIndex(null)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoveredIndex(null);
        }}
      >
        {vendorCategories.map((category, index) => (
          <Link
            key={category}
            ref={(element) => { optionRefs.current[index] = element; }}
            to="/explore"
            search={{ q: category, location: undefined, date: undefined }}
            onMouseEnter={() => setHoveredIndex(index)}
            onFocus={() => setHoveredIndex(index)}
            className="shrink-0 px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:text-primary"
          >
            {category}
          </Link>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-[2px] rounded-full bg-primary transition-[left,top,width,opacity] duration-300 ease-out"
        style={{ left: indicator.left, top: indicator.top, width: indicator.width, opacity: indicator.width ? 1 : 0 }}
      />
    </div>
  );
}
