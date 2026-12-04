import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BadgeCheck, CalendarCheck2, Quote, Sparkles } from "lucide-react";

import eventTeamHero from "@/assets/event-team-hero.jpg";
import heroAnimation from "@/assets/wedding-reception-conversation.gif";
import { Button } from "@/components/ui/button";
import { SearchPanel, SiteFooter, SiteHeader, TrustNote, VendorCard } from "@/components/marketplace/shared";
import { vendorCategories, vendors } from "@/lib/marketplace-data";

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
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="relative isolate min-h-[570px] overflow-hidden border-b border-border bg-black sm:min-h-[620px]" style={{ backgroundImage: `url(${eventTeamHero})`, backgroundSize: "cover", backgroundPosition: "center 42%" }}>
          <img src={heroAnimation} alt="" className="hero-video absolute inset-0 -z-20 size-full object-cover object-[center_42%]" aria-hidden="true" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/55 to-black/15" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/30 via-transparent to-black/10" />
          <div className="mx-auto flex min-h-[570px] max-w-[1440px] items-center px-5 pb-12 pt-14 sm:min-h-[620px] sm:px-8 lg:px-12">
            <div className="max-w-[570px] py-8">
              <span className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary"><Sparkles className="size-4" /> A marketplace for meaningful moments</span>
              <h1 className="max-w-[540px] font-serif text-5xl font-medium leading-[1.06] text-white sm:text-6xl">Find the right people for your perfect event.</h1>
              <p className="mt-5 max-w-[450px] text-base leading-7 text-white/85 sm:text-lg">Discover talented event professionals, explore their work and bring your vision to life.</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Button size="lg" className="h-12 px-6" asChild><Link to="/explore">Explore vendors <ArrowRight className="size-4" /></Link></Button>
                <Button size="lg" variant="outline" className="h-12 px-6 bg-card/85" asChild><Link to="/join/vendor">Become a vendor</Link></Button>
              </div>
              <div className="mt-6"><TrustNote light /></div>
            </div>
          </div>

          <div className="absolute right-[5%] top-8 hidden w-[222px] border border-border bg-card/95 p-3 shadow-marketplace lg:block">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-secondary font-serif text-lg text-secondary-foreground">W</span>
              <div className="min-w-0"><p className="truncate text-sm font-semibold">The Wed Story</p><p className="text-xs text-muted-foreground">Photography · Mumbai</p></div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs"><span className="inline-flex items-center gap-1 text-muted-foreground"><BadgeCheck className="size-3.5 text-olive" /> Verified profile</span><span className="font-semibold">4.9 ★</span></div>
          </div>
          <div className="absolute bottom-8 right-[6%] hidden w-[235px] border border-border bg-card/95 p-3.5 shadow-marketplace lg:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">A lovely update</p>
            <div className="mt-2 flex gap-2.5"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><CalendarCheck2 className="size-4" /></span><div><p className="text-sm font-semibold">Enquiry sent</p><p className="mt-0.5 text-xs leading-4 text-muted-foreground">Your note is ready for the vendor.</p></div></div>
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

        <section className="bg-secondary/55">
          <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-8 lg:px-12 lg:py-16">
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">A few good finds</p><h2 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">People who make it feel personal.</h2></div>
              <Button variant="outline" asChild><Link to="/explore">Explore the marketplace <ArrowRight className="size-4" /></Link></Button>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {vendors.slice(0, 3).map((vendor) => <VendorCard key={vendor.id} vendor={vendor} />)}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 md:grid-cols-[0.8fr_1.2fr] md:items-center lg:px-12 lg:py-20">
          <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Made for people, not plans</p><h2 className="mt-2 max-w-md font-serif text-3xl font-medium sm:text-4xl">A little more ease in every step.</h2><p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">Tell a vendor what you have in mind. Talk through the details, review a quote and decide together—without building an event plan first.</p><Button className="mt-6" variant="outline" asChild><Link to="/how-it-works">See how it works <ArrowRight className="size-4" /></Link></Button></div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { number: "01", title: "Explore", text: "See real work from professionals who fit your style." },
              { number: "02", title: "Connect", text: "Share a few details directly with the vendor." },
              { number: "03", title: "Decide", text: "Review a clear quote before you commit." },
            ].map((step) => <div key={step.number} className="border-t-2 border-primary bg-card p-5"><span className="text-xs font-semibold text-primary">{step.number}</span><h3 className="mt-4 font-serif text-2xl">{step.title}</h3><p className="mt-2 text-sm leading-5 text-muted-foreground">{step.text}</p></div>)}
          </div>
        </section>

        <section className="border-y border-border bg-primary px-5 py-12 text-primary-foreground sm:px-8 lg:px-12">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary-foreground/75">For the people behind the magic</p><h2 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Your next client is looking for you.</h2></div>
            <Button variant="secondary" size="lg" className="h-12" asChild><Link to="/join/vendor">Showcase your work <ArrowRight className="size-4" /></Link></Button>
          </div>
        </section>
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
