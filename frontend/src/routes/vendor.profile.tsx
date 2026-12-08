import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  Globe2,
  Mail,
  MapPin,
  MessageCircle,
  PencilLine,
  Phone,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark, SiteFooter } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees } from "@/lib/marketplace-data";

export const Route = createFileRoute("/vendor/profile")({
  head: () => ({
    meta: [
      { title: "Vendor Profile | BookMyVendor" },
      { name: "description", content: "View and manage your business profile on BookMyVendor." },
    ],
  }),
  component: VendorProfilePage,
});

type ProfileData = {
  owner: string;
  business: string;
  email: string;
  phone: string;
  category: string;
  city: string;
  serviceArea: string;
  about: string;
  planName: string;
  planPrice: string;
  planDetails: string;
  priceBasis: string;
  availability: string;
  responseTime: string;
  accepting: boolean;
  portfolio: string[];
  published: boolean;
};

const key = "bookmyvendor-vendor-setup-preview";

function VendorProfilePage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<ProfileData | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      setProfile(null);
      return;
    }
    try {
      const raw = localStorage.getItem(key);
      if (raw) setProfile(JSON.parse(raw) as ProfileData);
    } catch {
      setProfile(null);
    }
  }, [isAuthenticated]);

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

  const publicVendorQuery = useQuery({
    queryKey: ["vendors", "public", remoteVendor?.slug || remoteVendor?.id],
    queryFn: () => marketplaceApi.getVendorProfile(remoteVendor!.slug || remoteVendor!.id),
    enabled: Boolean(remoteVendor?.slug || remoteVendor?.id),
    retry: false,
  });

  const deleteServiceMutation = useMutation({
    mutationFn: (serviceId: string) => marketplaceApi.deleteMyService(serviceId),
    onSuccess: () => {
      toast.success("Service package deleted.");
      void queryClient.invalidateQueries({ queryKey: ["vendors", "me", "services"] });
      if (remoteVendor?.id) {
        void queryClient.invalidateQueries({ queryKey: ["vendors", "public", remoteVendor.id] });
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not delete service package.");
    },
  });

  const remotePortfolioUrls =
    publicVendorQuery.data?.portfolios
      .flatMap((portfolio) => (portfolio.media ?? []).map((item) => item.secureUrl))
      .filter((url): url is string => Boolean(url)) ?? [];

  const uploadedCover = publicVendorQuery.data?.coverImageUrl || publicVendorQuery.data?.logoUrl;
  const portfolioItems =
    remotePortfolioUrls.length > 0
      ? remotePortfolioUrls
      : uploadedCover
        ? [uploadedCover]
        : (profile?.portfolio ?? []);

  const servicesList =
    (myServicesQuery.data?.services as
      | Array<{ id: string; name?: string; description?: string; startingPriceMinor?: number }>
      | undefined) ?? [];

  const firstService = servicesList[0];

  const displayName = remoteVendor?.businessName || profile?.business || user?.name || "Your business name";
  const displayCity = remoteVendor
    ? [remoteVendor.city, remoteVendor.state].filter(Boolean).join(", ")
    : profile?.city || "Your base city";
  const displayEmail = remoteVendor?.contactEmail || profile?.email || user?.email;
  const displayPhone = remoteVendor?.phoneNumber || profile?.phone;
  const displayAbout = remoteVendor?.description || profile?.about;
  const displayPlanName = firstService?.name || profile?.planName;
  const displayPlanDetails = firstService?.description || profile?.planDetails;
  const price =
    firstService?.startingPriceMinor !== undefined
      ? Math.round(firstService.startingPriceMinor / 100)
      : Number(profile?.planPrice ?? 0);
  const initials = displayName
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card px-5">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" asChild>
              <Link to="/messages">
                <MessageCircle className="size-4" /> Client Messages
              </Link>
            </Button>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> Go to Home Page
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-5 py-7 sm:px-8 lg:px-12 lg:py-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Vendor view</p>
            <h1 className="mt-1 font-serif text-3xl font-medium sm:text-4xl">Your business profile</h1>
          </div>
          <span className="inline-flex items-center gap-2 border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
            <Globe2 className="size-4 text-primary" />
            {profile?.published || remoteVendor ? "Live on BookMyVendor" : "Draft · only you can see this"}
          </span>
        </div>

        <section className="border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center justify-between gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">
                {profile?.category || "Vendor"}
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-medium text-foreground sm:text-4xl">{displayName}</h2>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <MapPin className="size-3.5 text-primary" />
                {displayCity}
                {profile?.serviceArea ? ` · serving ${profile.serviceArea}` : ""}
              </p>
            </div>
            <div className="flex size-16 shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-serif text-xl font-semibold text-secondary-foreground">
              {initials || "V"}
            </div>
          </div>
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border pb-4 text-xs text-muted-foreground">
          {displayEmail && (
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-3.5 text-primary" /> {displayEmail}
            </span>
          )}
          {displayPhone && (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5 text-primary" /> {displayPhone}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Star className="size-3.5 fill-accent text-accent" />
            <strong className="text-foreground">New profile</strong> · No reviews yet
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5 text-primary" />
            Usually responds {profile?.responseTime?.replace("Within ", "within ").toLowerCase() || "within 24 hours"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            {remoteVendor?.verificationStatus === "VERIFIED" && Boolean(remoteVendor?.gstin) ? (
              <>
                <BadgeCheck className="size-3.5 text-olive" />
                GST Verified
              </>
            ) : (
              <>
                <ShieldCheck className="size-3.5 text-muted-foreground" />
                Unverified (GSTIN not provided)
              </>
            )}
          </span>
        </div>

        <div className="mt-7 grid gap-9 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <section className="border-b border-border pb-7">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">About</p>
              <h2 className="mt-2 font-serif text-2xl">
                A little about {profile?.owner || user?.name || "your work"}.
              </h2>
              <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-muted-foreground">
                {displayAbout ||
                  "Your introduction will tell clients about your approach, experience and the kind of work you love doing. Add it in your vendor studio to complete this section."}
              </p>
            </section>

            <section className="border-b border-border py-7">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Portfolio</p>
                  <h2 className="mt-1 font-serif text-2xl">Selected work</h2>
                </div>
                <span className="text-xs text-muted-foreground">{portfolioItems.length} items</span>
              </div>
              {portfolioItems.length ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {portfolioItems.map((item, index) =>
                    item.startsWith("data:") || item.startsWith("http") ? (
                      <img
                        key={`img-${index}`}
                        src={item}
                        alt={`Portfolio work ${index + 1}`}
                        className="aspect-[1.2/1] w-full border border-border object-cover"
                      />
                    ) : (
                      <div
                        key={`${item}-${index}`}
                        className="flex aspect-[1.2/1] flex-col items-center justify-center gap-2 border border-border bg-secondary/35 p-4 text-center"
                      >
                        <BriefcaseBusiness className="size-6 text-primary" />
                        <span className="line-clamp-2 text-xs text-muted-foreground">{item}</span>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Your portfolio will appear here when you add examples of your work in Vendor Studio.
                </p>
              )}
            </section>

            <section className="py-7">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Services & Pricing</p>
              <h2 className="mt-1 font-serif text-2xl">What you offer</h2>
              <div className="mt-4 divide-y divide-border border-y border-border">
                {servicesList.length > 0 ? (
                  servicesList.map((service) => {
                    const servicePrice =
                      service.startingPriceMinor !== undefined ? Math.round(service.startingPriceMinor / 100) : 0;
                    return (
                      <div
                        key={service.id}
                        className="flex flex-col justify-between gap-3 py-5 sm:flex-row sm:items-start"
                      >
                        <div>
                          <h3 className="font-medium">{service.name || "Untitled package"}</h3>
                          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                            {service.description || "Service details to be added"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-sm font-semibold">
                            From {servicePrice ? formatRupees(servicePrice) : "Price not set"}
                            {profile?.priceBasis === "per-hour"
                              ? " / hour"
                              : profile?.priceBasis === "per-guest"
                                ? " / guest"
                                : profile?.priceBasis === "custom"
                                  ? " · custom quote"
                                  : " / package"}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Edit service package"
                              onClick={() => void navigate({ to: "/vendor/dashboard" })}
                            >
                              <PencilLine className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Delete service package"
                              disabled={deleteServiceMutation.isPending}
                              onClick={() => deleteServiceMutation.mutate(service.id)}
                            >
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : displayPlanName ? (
                  <div className="flex flex-col justify-between gap-3 py-5 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="font-medium">{displayPlanName}</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
                        {displayPlanDetails || "Service details to be added"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold">
                      From {price ? formatRupees(price) : "Price not set"}
                      {profile?.priceBasis === "per-hour"
                        ? " / hour"
                        : profile?.priceBasis === "per-guest"
                          ? " / guest"
                          : profile?.priceBasis === "custom"
                            ? " · custom quote"
                            : " / package"}
                    </span>
                  </div>
                ) : (
                  <div className="py-5">
                    <p className="font-medium">No service plan added yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Add your starting package and pricing in Vendor Studio so clients can request accurate quotes.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="border border-border bg-card p-5 shadow-marketplace sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Vendor Workspace</p>
              <h2 className="mt-2 font-serif text-2xl">Manage your studio.</h2>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Reply to client enquiries, update your service plans, or track your bookings.
              </p>
              <div className="mt-5 space-y-2.5">
                <Button className="w-full justify-start" asChild>
                  <Link to="/messages">
                    <MessageCircle className="size-4" /> Client Messages
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link to="/dashboard">
                    <CalendarDays className="size-4" /> Bookings & Enquiries
                  </Link>
                </Button>
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link to="/vendor/dashboard">
                    <PencilLine className="size-4" /> Edit Profile in Studio
                  </Link>
                </Button>
              </div>
            </div>

            <div className="border border-border bg-secondary/35 p-4">
              <p className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="size-4 text-primary" /> Availability & Verification
              </p>
              <p className={`mt-2 inline-flex items-center gap-2 text-xs ${profile?.accepting !== false ? "text-olive" : "text-muted-foreground"}`}>
                <span className={`size-2 rounded-full ${profile?.accepting !== false ? "bg-success" : "bg-muted-foreground"}`} />
                {profile?.accepting !== false ? "Accepting new client enquiries" : "Enquiries paused"}
              </p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Verification status:{" "}
                <strong className="text-foreground">
                  {remoteVendor?.verificationStatus === "VERIFIED" && Boolean(remoteVendor?.gstin)
                    ? "Verified (GSTIN)"
                    : "Unverified (No GSTIN)"}
                </strong>
                . Verified badge is awarded to vendors registered with a valid GST number.
              </p>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
