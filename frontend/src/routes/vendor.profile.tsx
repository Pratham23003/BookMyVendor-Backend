import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, BriefcaseBusiness, Clock3, Globe2, MapPin, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees } from "@/lib/marketplace-data";
import profileCover from "@/assets/vendor-photography.jpg";

export const Route = createFileRoute("/vendor/profile")({
  head: () => ({ meta: [{ title: "Profile preview | BookMyVendor" }, { name: "description", content: "Preview your vendor profile as clients will see it." }] }),
  component: VendorProfilePreview,
});

type ProfileData = {
  owner: string; business: string; email: string; phone: string; category: string; city: string;
  serviceArea: string; about: string; planName: string; planPrice: string; planDetails: string;
  priceBasis: string; availability: string; responseTime: string; accepting: boolean; portfolio: string[]; published: boolean;
};
const key = "bookmyvendor-vendor-setup-preview";

function VendorProfilePreview() {
  const { user, isAuthenticated } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setProfile(JSON.parse(raw) as ProfileData);
    } catch { setProfile(null); }
  }, []);

  const myVendorQuery = useQuery({
    queryKey: ["vendors", "me"],
    queryFn: () => marketplaceApi.getMyVendorProfile(),
    enabled: isAuthenticated,
    retry: false,
  });

  const myServicesQuery = useQuery({
    queryKey: ["vendors", "me", "services"],
    queryFn: () => marketplaceApi.listMyServices(),
    enabled: isAuthenticated,
    retry: false,
  });

  const remoteVendor = myVendorQuery.data?.vendor;
  const firstService = myServicesQuery.data?.services?.[0] as
    | { name?: string; description?: string; startingPriceMinor?: number }
    | undefined;

  const displayName = remoteVendor?.businessName || profile?.business || "Your business name";
  const displayCity = remoteVendor
    ? [remoteVendor.city, remoteVendor.state].filter(Boolean).join(", ")
    : profile?.city || "Your base city";
  const displayAbout = remoteVendor?.description || profile?.about;
  const displayPlanName = firstService?.name || profile?.planName;
  const displayPlanDetails = firstService?.description || profile?.planDetails;
  const price =
    firstService?.startingPriceMinor !== undefined
      ? Math.round(firstService.startingPriceMinor / 100)
      : Number(profile?.planPrice ?? 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card px-5"><div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between"><BrandMark /><a href="/" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Go to Home Page</a></div></header>
      <main className="mx-auto max-w-[1320px] px-5 py-7 sm:px-8 lg:px-12 lg:py-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Client view</p><h1 className="mt-1 font-serif text-3xl sm:text-4xl">Your profile preview</h1></div><span className="inline-flex items-center gap-2 border border-border bg-card px-3 py-2 text-xs text-muted-foreground"><Globe2 className="size-4" />{profile?.published || remoteVendor ? "Published in this preview" : "Draft preview · only you can see this"}</span></div>
        <section className="relative flex min-h-[230px] items-end overflow-hidden bg-secondary sm:min-h-[330px]">
          <img src={profileCover} alt="Event work portfolio cover preview" className="absolute inset-0 size-full object-cover" /><div className="absolute inset-0 bg-secondary/60" />
          <div className="relative z-10 flex w-full items-end justify-between gap-5 p-6 text-primary-foreground sm:p-9"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary-foreground/75">{profile?.category || "Service category"}</p><h2 className="mt-2 font-serif text-3xl sm:text-5xl">{displayName}</h2><p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-primary-foreground/85"><MapPin className="size-4" />{displayCity}{profile?.serviceArea ? ` · serving ${profile.serviceArea}` : ""}</p></div><div className="hidden size-16 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-2xl font-semibold sm:flex">{displayName.charAt(0)}</div></div>
        </section>
        <div className="mt-7 grid gap-9 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-border pb-5 text-sm"><span className="inline-flex items-center gap-1.5 text-muted-foreground"><Star className="size-4 fill-accent text-accent" /><strong className="text-foreground">New profile</strong><span>· No reviews yet</span></span><span className="inline-flex items-center gap-1.5 text-muted-foreground"><Clock3 className="size-4" />Usually responds {profile?.responseTime?.replace("Within ", "within ").toLowerCase() || "within 24 hours"}</span><span className="inline-flex items-center gap-1.5 text-muted-foreground"><BadgeCheck className="size-4" />{remoteVendor?.verificationStatus ?? "Verification pending"}</span></div>
            <section className="border-b border-border py-7"><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">About</p><h2 className="mt-2 font-serif text-2xl">A little about {profile?.owner || user?.name || "your work"}.</h2><p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-muted-foreground">{displayAbout || "Your introduction will tell clients about your approach, experience and the kind of work you love doing. Add it in your vendor studio to complete this section."}</p></section>
            <section className="border-b border-border py-7"><div className="flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Portfolio</p><h2 className="mt-1 font-serif text-2xl">Selected work</h2></div><span className="text-xs text-muted-foreground">{profile?.portfolio.length ?? 0} items</span></div>{profile?.portfolio.length ? <div className="mt-4 grid gap-3 sm:grid-cols-3">{profile.portfolio.map((item, index) => (item.startsWith("data:") || item.startsWith("http") ? <img key={`img-${index}`} src={item} alt={`Portfolio work ${index + 1}`} className="aspect-[1.2/1] w-full border border-border object-cover" /> : <div key={`${item}-${index}`} className="flex aspect-[1.2/1] flex-col items-center justify-center gap-2 border border-border bg-secondary/35 p-4 text-center"><BriefcaseBusiness className="size-6 text-primary" /><span className="line-clamp-2 text-xs text-muted-foreground">{item}</span></div>))}</div> : <p className="mt-3 text-sm text-muted-foreground">Your portfolio will appear here when you add examples of your work.</p>}</section>
            <section className="py-7"><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Services</p><h2 className="mt-1 font-serif text-2xl">Ways we can help</h2><div className="mt-4 border-y border-border">{displayPlanName ? <div className="flex flex-col justify-between gap-3 py-5 sm:flex-row sm:items-start"><div><h3 className="font-medium">{displayPlanName}</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">{displayPlanDetails || "Service details to be added"}</p></div><span className="shrink-0 text-sm font-semibold">From {price ? formatRupees(price) : "Price not set"}{profile?.priceBasis === "per-hour" ? " / hour" : profile?.priceBasis === "per-guest" ? " / guest" : profile?.priceBasis === "custom" ? " · custom quote" : " / package"}</span></div> : <div className="py-5"><p className="font-medium">Add your first service plan</p><p className="mt-1 text-sm text-muted-foreground">Clients will see what you offer and the starting price here.</p></div>}</div><p className="mt-3 text-xs text-muted-foreground">Final pricing may vary based on your event requirements. You’ll agree the exact scope in a quotation.</p></section>
          </div>
          <aside className="lg:sticky lg:top-24 lg:self-start"><div className="border border-border bg-card p-5 shadow-marketplace sm:p-6"><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Enquiries</p><h2 className="mt-2 font-serif text-2xl">Start a conversation.</h2><div className="my-5 border-y border-border py-4"><span className="text-xs text-muted-foreground">Starting from</span><p className="mt-1 text-2xl font-semibold">{price ? formatRupees(price) : "Add a plan"}</p><p className="mt-1 text-xs text-muted-foreground">{displayPlanName || "Your service plan"}</p></div><p className={`mb-4 inline-flex items-center gap-2 text-sm ${profile?.accepting ? "text-olive" : "text-muted-foreground"}`}><span className={`size-2 rounded-full ${profile?.accepting ? "bg-success" : "bg-muted-foreground"}`} />{profile?.accepting ? "Open to enquiries" : "Not accepting enquiries"}</p><Button className="h-11 w-full" disabled><MessageCircle className="size-4" /> Contact vendor</Button><p className="mt-3 text-center text-xs text-muted-foreground">Messaging will be available when connected.</p></div><div className="mt-4 border border-border bg-secondary/35 p-4"><p className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 text-primary" />Trust & verification</p><p className="mt-2 text-xs leading-5 text-muted-foreground">Verification status will be described clearly after the platform review flow is connected. This preview makes no verification claims.</p></div><a href="/vendor/dashboard" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary">Edit profile in vendor studio <ArrowLeft className="size-4 rotate-180" /></a></aside>
        </div>
      </main>
    </div>
  );
}
