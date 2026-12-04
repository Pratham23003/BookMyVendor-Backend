import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, MessageCircle, Search, Send, ShieldCheck, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How BookMyVendor works | Find and connect with event vendors" },
      { name: "description", content: "Explore event professionals, share what you need and review a quote before you decide." },
      { property: "og:title", content: "How BookMyVendor works" },
      { property: "og:description", content: "Explore event professionals, share what you need and review a quote before you decide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorksPage,
});

const steps = [
  {
    number: "01",
    icon: Search,
    badge: "Discover",
    title: "Find a good fit",
    detail: "Browse verified vendor profiles, inspect real event portfolios and filter by city, service, budget and reputation.",
  },
  {
    number: "02",
    icon: MessageCircle,
    badge: "Connect",
    title: "Talk it through",
    detail: "Send an enquiry directly to the vendor and discuss requirements, dates and custom ideas over real-time chat.",
  },
  {
    number: "03",
    icon: Send,
    badge: "Negotiate",
    title: "Review a quote",
    detail: "Receive an itemized quotation with clear pricing and 48-hour validity—ask questions and accept only when it fits.",
  },
  {
    number: "04",
    icon: Check,
    badge: "Celebrate",
    title: "Make it official",
    detail: "Vendor confirms feasibility within 24 hours, unlocking secure advance booking and protected milestone completion.",
  },
];

function HowItWorksPage() {
  const { user, loading } = useSession();
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % steps.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div>
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b border-border bg-secondary/55 px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <div className="mx-auto grid max-w-[1160px] gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="animate-fade-up inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                <Sparkles className="size-4" /> No rigid event plan required
              </p>
              <h1
                className="animate-fade-up mt-4 max-w-2xl font-serif text-5xl font-medium leading-[1.08] sm:text-6xl"
                style={{ animationDelay: "90ms" }}
              >
                Good conversations come before great celebrations.
              </h1>
              <p
                className="animate-fade-up mt-5 max-w-xl text-base leading-7 text-muted-foreground"
                style={{ animationDelay: "180ms" }}
              >
                Discover a verified professional, share what you envision and move from enquiry to confirmed booking—one transparent step at a time.
              </p>
              <div className="animate-fade-up mt-7 flex flex-wrap items-center gap-3" style={{ animationDelay: "260ms" }}>
                <Button className="group h-12 px-6" asChild>
                  <Link to="/explore">
                    Explore vendors
                    <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </Link>
                </Button>
                {!loading && !user && (
                  <Button variant="outline" className="h-12 px-6 bg-card" asChild>
                    <Link to="/join/vendor">Join as a vendor</Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="animate-fade-up animate-float-gentle border border-border bg-card p-6 shadow-marketplace" style={{ animationDelay: "220ms" }}>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                  <ShieldCheck className="size-4 text-olive" /> Live Journey Preview
                </span>
                <span className="text-xs font-semibold text-muted-foreground">Step {steps[activeStep]?.number} / 04</span>
              </div>
              <div className="mt-4 space-y-2.5">
                {steps.map((step, index) => {
                  const Icon = step.icon;
                  const isActive = activeStep === index;
                  return (
                    <button
                      key={step.number}
                      type="button"
                      onClick={() => setActiveStep(index)}
                      className={`flex w-full items-center gap-3.5 border p-3 text-left transition-all duration-300 ${
                        isActive
                          ? "translate-x-1 border-foreground bg-foreground text-background shadow-sm"
                          : "border-border bg-background/60 text-foreground hover:border-primary/40 hover:bg-background"
                      }`}
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors duration-300 ${
                          isActive ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{step.title}</p>
                        <p className={`truncate text-xs ${isActive ? "text-background/75" : "text-muted-foreground"}`}>
                          {step.badge} workflow stage
                        </p>
                      </div>
                      <span className={`text-xs font-semibold ${isActive ? "text-accent" : "text-muted-foreground"}`}>
                        {step.number}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1160px] px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
          <div className="grid gap-5 md:grid-cols-2">
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isActive = activeStep === index;
              return (
                <article
                  key={step.number}
                  onMouseEnter={() => setActiveStep(index)}
                  className={`group animate-fade-up relative overflow-hidden border bg-card p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-marketplace sm:p-8 ${
                    isActive ? "border-primary/60 shadow-marketplace" : "border-border"
                  }`}
                  style={{ animationDelay: `${index * 110}ms` }}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                      <span>Step {step.number}</span>
                      <span className="text-muted-foreground">·</span>
                      <span>{step.badge}</span>
                    </span>
                    <span
                      className={`flex size-10 items-center justify-center rounded-full transition-all duration-300 ${
                        isActive
                          ? "scale-110 bg-primary text-primary-foreground"
                          : "bg-secondary text-primary group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground"
                      }`}
                    >
                      <Icon className="size-4" />
                    </span>
                  </div>
                  <h2 className="mt-5 font-serif text-3xl transition-colors duration-300 group-hover:text-primary">
                    {step.title}
                  </h2>
                  <p className="mt-2.5 max-w-md text-sm leading-6 text-muted-foreground">{step.detail}</p>
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 left-0 h-[3px] w-full origin-left bg-primary transition-transform duration-500 ${
                      isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                    }`}
                  />
                </article>
              );
            })}
          </div>
        </section>

        <section className="animate-fade-up border-t border-border bg-secondary/35 px-5 py-12 text-center sm:px-8 lg:px-12" style={{ animationDelay: "350ms" }}>
          <h2 className="font-serif text-3xl">The right people are out there.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Compare curated professionals, discuss your celebration details and book with confidence.
          </p>
          <Button className="group mt-6 h-11 px-6" asChild>
            <Link to="/explore">
              Start exploring
              <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
