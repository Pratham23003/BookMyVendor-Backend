import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, MessageCircle, Search, Send, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";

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
  { number: "01", icon: Search, title: "Find a good fit", detail: "Browse real vendor profiles, compare their work and filter by the things that matter to you." },
  { number: "02", icon: MessageCircle, title: "Talk it through", detail: "Send a note directly to the professional. Share your date, ideas and the details you already know." },
  { number: "03", icon: Send, title: "Review a quote", detail: "Your vendor sends a clear quotation. Ask questions, consider the details and accept only when it feels right." },
  { number: "04", icon: Check, title: "Make it official", detail: "When both of you are ready, the booking and payment steps can follow through your connected platform." },
];

function HowItWorksPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="border-b border-border bg-secondary/55 px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <div className="mx-auto max-w-[1100px]">
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.13em] text-primary"><Sparkles className="size-4" /> No event plan required</p>
            <h1 className="mt-4 max-w-3xl font-serif text-5xl font-medium leading-[1.08] sm:text-6xl">Good conversations come before great celebrations.</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">Discover a professional, tell them what you have in mind and move forward together—one clear step at a time.</p>
            <Button className="mt-7 h-12 px-6" asChild><Link to="/explore">Explore vendors <ArrowRight className="size-4" /></Link></Button>
          </div>
        </section>
        <section className="mx-auto max-w-[1100px] px-5 py-12 sm:px-8 lg:px-12 lg:py-16">
          <div className="grid gap-0 md:grid-cols-2">
            {steps.map((step) => {
              const Icon = step.icon;
              return <article key={step.number} className="border-b border-border py-7 md:px-8 md:py-9 odd:md:border-r odd:md:pl-0 even:md:pr-0">
                <div className="flex items-center justify-between"><span className="text-sm font-semibold text-primary">{step.number}</span><Icon className="size-5 text-primary" /></div>
                <h2 className="mt-5 font-serif text-3xl">{step.title}</h2>
                <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{step.detail}</p>
              </article>;
            })}
          </div>
        </section>
        <section className="border-t border-border px-5 py-12 text-center sm:px-8 lg:px-12">
          <h2 className="font-serif text-3xl">The right people are out there.</h2>
          <Button className="mt-5" asChild><Link to="/explore">Start exploring <ArrowRight className="size-4" /></Link></Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}