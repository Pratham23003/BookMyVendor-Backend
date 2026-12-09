import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight, BadgeCheck, BriefcaseBusiness, Camera, Check, CheckCircle2, ChevronRight,
  CircleHelp, Clock3, Eye, FileCheck2, Globe2, Home, ImagePlus, Landmark, MapPin, MessageCircle,
  Save, ShieldCheck, Sparkles, Store, Upload, UserRound, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BrandMark } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { ApiClientError } from "@/lib/api-client";
import { isValidGstin } from "@/lib/api";
import { authApi } from "@/lib/auth-api";
import { marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees, vendorCategories } from "@/lib/marketplace-data";
import { workflowApi } from "@/lib/workflow-api";

export const Route = createFileRoute("/vendor/dashboard")({
  head: () => ({ meta: [{ title: "Vendor studio | BookMyVendor" }, { name: "description", content: "Set up your vendor profile and services." }] }),
  component: VendorDashboard,
});

type Setup = {
  owner: string; business: string; email: string; phone: string; category: string;
  city: string; serviceArea: string; about: string; planName: string; planPrice: string;
  planDetails: string; priceBasis: string; availability: string; responseTime: string; accepting: boolean;
  portfolio: string[];
  gstin: string;
  bankAccountHolder: string;
  bankName: string;
  bankAccountType: "SAVINGS" | "CURRENT";
  bankAccountNumber: string;
  bankConfirmAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  bankUpiId: string;
};
const blankSetup: Setup = {
  owner: "", business: "", email: "", phone: "", category: "", city: "", serviceArea: "",
  about: "", planName: "", planPrice: "", planDetails: "", priceBasis: "per-event", availability: "", responseTime: "Within 24 hours", accepting: true, portfolio: [],
  gstin: "",
  bankAccountHolder: "",
  bankName: "",
  bankAccountType: "CURRENT",
  bankAccountNumber: "",
  bankConfirmAccountNumber: "",
  bankIfsc: "",
  bankBranch: "",
  bankUpiId: "",
};
const steps = [
  { id: "business", label: "Business details", icon: UserRound, hint: "Your business identity and contact details" },
  { id: "services", label: "Services & location", icon: MapPin, hint: "Help the right clients find you" },
  { id: "plans", label: "Service plans", icon: BriefcaseBusiness, hint: "Show what clients can book or ask about" },
  { id: "portfolio", label: "Portfolio", icon: Camera, hint: "Give clients a feel for your work" },
  { id: "availability", label: "Availability", icon: Clock3, hint: "Set expectations for new enquiries" },
  { id: "bank", label: "Bank account", icon: Landmark, hint: "Add payout bank details for client settlements" },
  { id: "verification", label: "Verification", icon: ShieldCheck, hint: "Build confidence with clear checks" },
] as const;
type StepId = typeof steps[number]["id"];
const storageKey = "bookmyvendor-vendor-setup-preview";

function VendorDashboard() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [form, setForm] = useState<Setup>(blankSetup);
  const [active, setActive] = useState<StepId>("business");
  const [saved, setSaved] = useState(false);
  const [savingRemote, setSavingRemote] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [published, setPublished] = useState(false);
  const [portfolioFiles, setPortfolioFiles] = useState<File[]>([]);

  const myVendorQuery = useQuery({
    queryKey: ["vendors", "me"],
    queryFn: async () => {
      try {
        return await marketplaceApi.getMyVendorProfile();
      } catch (error) {
        if (error instanceof ApiClientError && (error.status === 404 || error.status === 401 || error.status === 403)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const myServicesQuery = useQuery({
    queryKey: ["vendors", "me", "services"],
    queryFn: () => marketplaceApi.listMyServices(),
    enabled: isAuthenticated && Boolean(myVendorQuery.data?.vendor),
    retry: false,
  });

  const publicVendorQuery = useQuery({
    queryKey: ["vendors", "public", myVendorQuery.data?.vendor?.slug || myVendorQuery.data?.vendor?.id],
    queryFn: () =>
      marketplaceApi.getVendorProfile(myVendorQuery.data!.vendor!.slug || myVendorQuery.data!.vendor!.id),
    enabled: Boolean(myVendorQuery.data?.vendor?.slug || myVendorQuery.data?.vendor?.id),
    retry: false,
  });

  useEffect(() => {
    const firstService = myServicesQuery.data?.services?.[0] as
      | { name?: string; description?: string; startingPriceMinor?: number }
      | undefined;
    if (!firstService) return;
    setForm((current) => ({
      ...current,
      planName: firstService.name || current.planName,
      planPrice:
        firstService.startingPriceMinor !== undefined
          ? String(Math.round(firstService.startingPriceMinor / 100))
          : current.planPrice,
      planDetails: firstService.description || current.planDetails,
    }));
  }, [myServicesQuery.data]);

  useEffect(() => {
    const urls =
      publicVendorQuery.data?.portfolios
        .flatMap((portfolio) => (portfolio.media ?? []).map((item) => item.secureUrl))
        .filter((url): url is string => Boolean(url)) ?? [];
    if (urls.length === 0) return;
    setForm((current) => ({
      ...current,
      portfolio: urls,
    }));
  }, [publicVendorQuery.data]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const value = JSON.parse(stored) as Partial<Setup> & { published?: boolean };
        setForm({ ...blankSetup, ...value });
        setPublished(value.published === true);
      }
    } catch { /* Ignore invalid preview data and start with a clean draft. */ }
  }, []);

  useEffect(() => {
    const vendor = myVendorQuery.data?.vendor;
    if (!vendor) return;
    setForm((current) => ({
      ...current,
      owner: current.owner || user?.name || "",
      business: vendor.businessName || current.business,
      email: vendor.contactEmail || current.email,
      phone: vendor.phoneNumber || current.phone,
      city: [vendor.city, vendor.state].filter(Boolean).join(", ") || current.city,
      serviceArea: vendor.addressLine || current.serviceArea,
      about: vendor.description || current.about,
      gstin: vendor.gstin || current.gstin,
    }));
    setPublished(true);
  }, [myVendorQuery.data, user?.name]);

  const vendorVerificationStatus = myVendorQuery.data?.vendor?.verificationStatus;
  const hasGstin = Boolean(myVendorQuery.data?.vendor?.gstin?.trim());
  const isPhoneVerified = Boolean(myVendorQuery.data?.vendor?.phoneVerified);
  const trimmedGstin = form.gstin.trim().toUpperCase();
  const isGstinValidOrEmpty = !trimmedGstin || isValidGstin(trimmedGstin);
  const isVendorVerified = (vendorVerificationStatus === "VERIFIED" && hasGstin) || Boolean(trimmedGstin && isValidGstin(trimmedGstin));

  const cleanAccountNumber = form.bankAccountNumber.replace(/\D/g, "");
  const cleanConfirmAccountNumber = form.bankConfirmAccountNumber.replace(/\D/g, "");
  const cleanIfsc = form.bankIfsc.trim().toUpperCase();
  const isAccountNumberValid = /^\d{9,18}$/.test(cleanAccountNumber);
  const isAccountNumberMatch = cleanAccountNumber.length > 0 && cleanAccountNumber === cleanConfirmAccountNumber;
  const isIfscValid = /^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc);
  const isUpiValid = !form.bankUpiId.trim() || /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9]{2,}$/.test(form.bankUpiId.trim());

  const complete = useMemo(() => ({
    business: Boolean(form.owner.trim() && form.business.trim() && form.email.trim() && form.phone.trim()),
    services: Boolean(form.category && form.city.trim() && form.serviceArea.trim() && form.about.trim()),
    plans: Boolean(form.planName.trim() && Number(form.planPrice) > 0 && form.planDetails.trim()),
    portfolio: form.portfolio.length > 0,
    availability: Boolean(form.availability && form.responseTime),
    bank: Boolean(
      form.bankAccountHolder.trim() &&
      form.bankName.trim() &&
      isAccountNumberValid &&
      isAccountNumberMatch &&
      isIfscValid &&
      isUpiValid,
    ),
    verification: Boolean(form.owner.trim() && form.business.trim() && form.email.trim() && form.phone.trim() && isGstinValidOrEmpty),
  }), [form, isGstinValidOrEmpty, isAccountNumberValid, isAccountNumberMatch, isIfscValid, isUpiValid]);
  const doneCount = Object.values(complete).filter(Boolean).length;
  const progress = Math.round((doneCount / steps.length) * 100);
  const activeIndex = steps.findIndex((step) => step.id === active);

  function update<K extends keyof Setup>(key: K, value: Setup[K]) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      try {
        localStorage.setItem(storageKey, JSON.stringify({ ...next, published }));
        setSaved(true);
      } catch {
        setSaved(false);
      }
      return next;
    });
  }
  async function saveDraft() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...form, published }));
      setSaved(true);
      setNotice("Draft saved locally.");
      toast.success("Draft saved locally.");
    } catch {
      setNotice("This browser could not save the draft. Check its storage settings and try again.");
      toast.error("Could not save draft locally.");
    }
  }
  async function publishProfile() {
    if (!complete.business || !complete.services || !complete.plans) {
      setNotice("Complete business details, services and location, and one service plan before publishing.");
      return;
    }
    if (!isAuthenticated) {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ ...form, published: true }));
        setPublished(true);
        setNotice("Saved locally. Sign in to sync your vendor profile with the backend.");
      } catch {
        setNotice("This browser could not save the profile.");
      }
      return;
    }
    if (form.about.trim().length < 20) {
      setNotice("Please write at least 20 characters in 'About your work' before publishing.");
      return;
    }
    if (trimmedGstin && !isValidGstin(trimmedGstin)) {
      const msg = "Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or leave GST blank.";
      setNotice(msg);
      toast.error(msg);
      return;
    }
    const [rawCity = "", rawState = ""] = form.city.split(",").map((part) => part.trim());
    const city = rawCity || form.city.trim();
    const state = rawState || city;
    const addressLine = form.serviceArea.trim().length >= 5 ? form.serviceArea.trim() : `${city} service area`;

    setSavingRemote(true);
    setNotice("");
    try {
      if (myVendorQuery.data?.vendor) {
        await marketplaceApi.updateMyVendorProfile({
          businessName: form.business.trim(),
          description: form.about.trim(),
          contactEmail: form.email.trim(),
          phoneNumber: form.phone.trim(),
          addressLine,
          city,
          state,
          ...(trimmedGstin ? { gstin: trimmedGstin } : {}),
        });
        setNotice("Vendor profile updated on BookMyVendor.");
      } else {
        await authApi.onboardVendor({
          businessName: form.business.trim(),
          description: form.about.trim(),
          contactEmail: form.email.trim(),
          phoneNumber: form.phone.trim(),
          addressLine,
          city,
          state,
          postalCode: "110001",
          country: "India",
          ...(trimmedGstin ? { gstin: trimmedGstin } : {}),
        });
      }

      const [catsRes, servicesRes] = await Promise.all([
        marketplaceApi.listCategories(),
        marketplaceApi.listMyServices().catch(() => ({ services: [] })),
      ]);
      if (catsRes.categories.length > 0) {
        const lowerCat = form.category.toLowerCase();
        const matched =
          catsRes.categories.find(
            (c) =>
              c.name.toLowerCase() === lowerCat ||
              c.slug.toLowerCase() === lowerCat ||
              lowerCat.includes(c.name.toLowerCase().split(" ")[0] ?? ""),
          ) ?? catsRes.categories[0]!;
        const planDesc =
          form.planDetails.trim().length >= 10
            ? form.planDetails.trim()
            : `${form.planName.trim()} — ${form.planDetails.trim() || "Full event service package"}`.padEnd(10, ".");
        const existingServices = servicesRes.services ?? [];
        if (existingServices.length === 0) {
          await marketplaceApi.createMyService({
            categoryId: matched.id,
            name: form.planName.trim(),
            description: planDesc,
            startingPriceMinor: Math.max(100, Math.round(Number(form.planPrice) * 100)),
            pricingDescription: form.priceBasis,
          });
        } else {
          await marketplaceApi.updateMyService(existingServices[0]!.id, {
            categoryId: matched.id,
            name: form.planName.trim(),
            description: planDesc,
            startingPriceMinor: Math.max(100, Math.round(Number(form.planPrice) * 100)),
            pricingDescription: form.priceBasis,
          });
        }
      }

      try {
        if (portfolioFiles.length > 0) {
          await marketplaceApi.uploadCoverImage(portfolioFiles[0]!);
          let portfolioId = publicVendorQuery.data?.portfolios?.[0]?.id;
          if (!portfolioId) {
            const created = await marketplaceApi.createPortfolioItem("Selected work");
            portfolioId = created.portfolio?.id;
          }
          if (portfolioId) {
            await marketplaceApi.uploadPortfolioMedia(portfolioId, portfolioFiles);
          }
          setPortfolioFiles([]);
        }
      } catch {
        /* Non-fatal if media upload fails */
      }

      try {
        await marketplaceApi.publishMyVendorProfile();
        setNotice("Vendor profile and service plan published to BookMyVendor Discovery.");
      } catch (pubErr) {
        const msg = pubErr instanceof ApiClientError ? pubErr.message : "";
        setNotice(
          msg.includes("VERIFIED")
            ? "Profile & service plan saved. Your listing will go live in Discovery once verification is approved."
            : msg || "Profile & service plan saved.",
        );
      }

      localStorage.setItem(storageKey, JSON.stringify({ ...form, published: true }));
      setPublished(true);
      setSaved(true);
      toast.success("Vendor profile & service plan saved.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["vendors", "me"] }),
        queryClient.invalidateQueries({ queryKey: ["vendors", "public"] }),
      ]);
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : "Unable to save vendor profile.";
      setNotice(message);
      toast.error(message);
    } finally {
      setSavingRemote(false);
    }
  }
  function addPortfolio(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files).slice(0, 6 - form.portfolio.length);
    setPortfolioFiles((prev) => [...prev, ...selected].slice(0, 6));
    selected.forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = typeof reader.result === "string" ? reader.result : file.name;
          setForm((current) => ({
            ...current,
            portfolio: [...current.portfolio, result].slice(0, 6),
          }));
          setSaved(false);
        };
        reader.readAsDataURL(file);
      });
  }

  const progressLabel = progress === 100 ? "All set" : `${doneCount} of ${steps.length} sections ready`;

  const hasVendorRole = user?.roles?.some((r) => String(r).toUpperCase() === "VENDOR") ?? false;
  const hasVendorProfile = Boolean(myVendorQuery.data?.vendor);

  if (authLoading || (isAuthenticated && !hasVendorRole && myVendorQuery.isLoading)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 text-center">
        <Store className="size-8 animate-pulse text-primary" />
        <p className="mt-3 text-sm text-muted-foreground">Loading Vendor Studio...</p>
      </div>
    );
  }

  if (isAuthenticated && user && !hasVendorRole && !hasVendorProfile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-5 text-center">
        <Store className="size-9 text-primary" />
        <h1 className="mt-4 font-serif text-3xl font-medium">Vendor Studio is for registered vendors</h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Your account is currently a consumer account. Switch to your dashboard or apply to become a vendor.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild><Link to="/">Go to Home Page</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-border bg-card px-4 sm:px-7">
        <div className="flex items-center gap-4"><BrandMark compact /><span className="hidden border-l border-border pl-4 text-sm text-muted-foreground sm:block">Vendor studio</span></div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
            <span className={`size-2 rounded-full ${isAuthenticated ? "bg-olive" : "bg-accent"}`} />{" "}
            {isAuthenticated ? "Synced with BookMyVendor" : "Frontend preview"}
          </span>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/">
              <Home className="size-4" /> Home
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/messages">
              <MessageCircle className="size-4" /> Messages
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={saveDraft}>
            <Save className="size-4" /> Save draft
          </Button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] md:min-h-[calc(100vh-68px)] md:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="border-b border-border bg-card md:border-b-0 md:border-r">
          <div className="px-5 pb-3 pt-6"><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Your setup</p><div className="mt-3 flex items-end justify-between"><span className="font-serif text-3xl">{progress}%</span><span className="pb-1 text-xs text-muted-foreground">{progressLabel}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div></div>
          <nav className="flex gap-1 overflow-x-auto px-3 py-2 md:flex-col md:overflow-visible" aria-label="Vendor onboarding steps">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return <button key={step.id} type="button" onClick={() => { setActive(step.id); setNotice(""); }} className={`flex min-w-max items-center gap-3 rounded-sm px-3 py-3 text-left transition-colors md:w-full ${active === step.id ? "bg-secondary/70 text-foreground" : "text-muted-foreground hover:bg-muted"}`} aria-current={active === step.id ? "step" : undefined}>
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-full ${complete[step.id] ? "bg-olive/15 text-olive" : active === step.id ? "bg-primary/10 text-primary" : "bg-muted"}`}>{complete[step.id] ? <Check className="size-4" /> : <Icon className="size-4" />}</span><span className="text-sm font-medium">{step.label}</span>{complete[step.id] && <span className="ml-auto text-[10px] uppercase tracking-wide text-olive">Done</span>}
              </button>;
            })}
          </nav>
          <div className="border-t border-border px-4 py-4">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Client inbox</p>
            <div className="mt-2 space-y-1">
              <Link to="/messages" className="flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted">
                <MessageCircle className="size-4 text-primary" /> Client Messages
              </Link>
              <Link to="/bookings" className="flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <BriefcaseBusiness className="size-4 text-primary" /> Enquiries &amp; Bookings
              </Link>
              <Link to="/dashboard" className="flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <BadgeCheck className="size-4 text-primary" /> Studio Summary
              </Link>
            </div>
          </div>
          <div className="hidden px-5 py-6 md:block"><div className="border-t border-border pt-5"><p className="flex items-center gap-2 text-xs font-semibold text-secondary"><CircleHelp className="size-4" /> Need a hand?</p><p className="mt-2 text-xs leading-5 text-muted-foreground">Your profile stays a draft until you choose to publish it.</p></div></div>
        </aside>

        <main className="min-w-0 px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10">
          <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Welcome to your studio</p><h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Build a profile clients can trust.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Add the details that help people understand your work, services and pricing. Your progress saves as a local preview.</p></div><Button variant="outline" size="sm" onClick={saveDraft}><Save className="size-4" /> {saved ? "Draft saved" : "Save progress"}</Button></div>
          <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_350px]">
            <section className="min-w-0 border border-border bg-card p-5 shadow-marketplace sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-border pb-5"><div><span className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Step {activeIndex + 1} of {steps.length}</span><h2 className="mt-1 font-serif text-2xl">{steps[activeIndex]?.label}</h2><p className="mt-1 text-sm text-muted-foreground">{steps[activeIndex]?.hint}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{complete[active] ? "Complete" : "Draft"}</span></div>
              <div className="space-y-5 py-6">
                {active === "business" && <>
                  <div className="grid gap-4 sm:grid-cols-2"><Field label="Owner / primary contact" value={form.owner} onChange={(v) => update("owner", v)} placeholder="Your full name" /><Field label="Business or professional name" value={form.business} onChange={(v) => update("business", v)} placeholder="The name clients will see" /></div>
                  <div className="grid gap-4 sm:grid-cols-2"><Field label="Business email" value={form.email} onChange={(v) => update("email", v)} type="email" placeholder="you@example.com" /><Field label="Phone number" value={form.phone} onChange={(v) => update("phone", v)} type="tel" placeholder="+91 98765 43210" /></div>
                  <InfoNote icon={<FileCheck2 className="size-4" />}>Email and phone verification can be connected later. This preview does not send verification codes.</InfoNote>
                </>}
                {active === "services" && <>
                  <div className="space-y-2"><Label>Primary service category</Label><Select value={form.category} onValueChange={(v) => update("category", v)}><SelectTrigger><SelectValue placeholder="Choose the service clients should find you for" /></SelectTrigger><SelectContent>{vendorCategories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select></div>
                  <div className="grid gap-4 sm:grid-cols-2"><Field label="Your base city" value={form.city} onChange={(v) => update("city", v)} placeholder="e.g. Mumbai, Maharashtra" /><Field label="Areas you serve" value={form.serviceArea} onChange={(v) => update("serviceArea", v)} placeholder="Cities, regions or travel radius" /></div>
                  <div className="space-y-2"><Label htmlFor="vendor-about">About your work</Label><Textarea id="vendor-about" value={form.about} onChange={(e) => update("about", e.target.value)} placeholder="Tell clients about your style, experience and what makes your service personal…" rows={5} /><p className="text-xs text-muted-foreground">A specific, warm introduction helps clients understand if you’re a good fit.</p></div>
                </>}
                {active === "plans" && <>
                  <InfoNote icon={<BriefcaseBusiness className="size-4" />}>Publish at least one clear service plan. Show what the starting price covers; final details can be agreed in a quotation.</InfoNote>
                  <div className="space-y-2"><Label htmlFor="plan-name">Plan or service name</Label><Input id="plan-name" value={form.planName} onChange={(e) => update("planName", e.target.value)} placeholder="e.g. Full-day wedding photography" /></div>
                  <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="plan-price">Starting price (₹)</Label><Input id="plan-price" type="number" min="1" value={form.planPrice} onChange={(e) => update("planPrice", e.target.value)} placeholder="48000" /></div><div className="space-y-2"><Label>Price basis</Label><Select value={form.priceBasis} onValueChange={(v) => update("priceBasis", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="per-event">Per event / package</SelectItem><SelectItem value="per-hour">Per hour</SelectItem><SelectItem value="per-guest">Per guest</SelectItem><SelectItem value="custom">Custom quote</SelectItem></SelectContent></Select></div></div>
                  <div className="space-y-2"><Label htmlFor="plan-details">What’s included</Label><Textarea id="plan-details" value={form.planDetails} onChange={(e) => update("planDetails", e.target.value)} placeholder="Coverage duration, team size, deliverables, setup…" rows={4} /></div>
                  <div className="space-y-2"><Label htmlFor="plan-exclusions">Anything clients should know</Label><Textarea id="plan-exclusions" placeholder="Travel, overtime, add-ons or items not included (optional)" rows={3} /></div>
                </>}
                {active === "portfolio" && <>
                  <div className="border border-dashed border-border bg-background p-7 text-center"><span className="mx-auto flex size-11 items-center justify-center rounded-full bg-secondary text-primary"><ImagePlus className="size-5" /></span><p className="mt-3 font-medium">Add a few examples of your work</p><p className="mt-1 text-sm text-muted-foreground">Choose image files to show in this local preview (up to 6).</p><label className="mt-4 inline-flex cursor-pointer items-center gap-2 border border-border bg-card px-4 py-2 text-sm font-medium hover:border-primary"><Upload className="size-4" /> Select images<input className="sr-only" type="file" accept="image/*" multiple onChange={(e) => addPortfolio(e.currentTarget.files)} /></label></div>
                  {form.portfolio.length > 0 ? <div className="space-y-2">{form.portfolio.map((name, i) => <div key={`${name}-${i}`} className="flex items-center gap-3 border border-border px-3 py-2.5"><Camera className="size-4 text-primary" /><span className="min-w-0 flex-1 truncate text-sm">{name}</span><button type="button" aria-label={`Remove ${name}`} onClick={() => update("portfolio", form.portfolio.filter((_, index) => index !== i))}><X className="size-4 text-muted-foreground" /></button></div>)}</div> : <p className="text-xs text-muted-foreground">Portfolio is optional for publishing, but strongly recommended.</p>}
                </>}
                {active === "availability" && <>
                  <div className="flex items-center justify-between gap-4 border border-border p-4"><div><p className="font-medium">Accepting new enquiries</p><p className="mt-1 text-xs text-muted-foreground">You can pause enquiries whenever you need.</p></div><button type="button" role="switch" aria-checked={form.accepting} onClick={() => update("accepting", !form.accepting)} className={`relative h-6 w-11 rounded-full transition-colors ${form.accepting ? "bg-olive" : "bg-muted-foreground/40"}`}><span className={`absolute top-1 size-4 rounded-full bg-white transition-all ${form.accepting ? "left-6" : "left-1"}`} /></button></div>
                  <div className="space-y-2"><Label htmlFor="availability">Availability notes</Label><Textarea id="availability" value={form.availability} onChange={(e) => update("availability", e.target.value)} placeholder="e.g. Weekends available; please enquire 3–4 weeks ahead" rows={4} /></div>
                  <div className="space-y-2"><Label>Typical response time</Label><Select value={form.responseTime} onValueChange={(v) => update("responseTime", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Within a few hours">Within a few hours</SelectItem><SelectItem value="Within 24 hours">Within 24 hours</SelectItem><SelectItem value="Within 2 days">Within 2 days</SelectItem></SelectContent></Select></div>
                  <InfoNote icon={<Clock3 className="size-4" />}>Availability is an indication only. Confirm the date with a client before agreeing to a booking.</InfoNote>
                </>}
                {active === "bank" && <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Account holder name"
                      value={form.bankAccountHolder}
                      onChange={(v) => update("bankAccountHolder", v)}
                      placeholder="e.g. Aarav Mehta or Studio Pvt Ltd"
                    />
                    <Field
                      label="Bank name"
                      value={form.bankName}
                      onChange={(v) => update("bankName", v)}
                      placeholder="e.g. HDFC Bank, SBI, ICICI Bank"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Account type</Label>
                      <Select
                        value={form.bankAccountType}
                        onValueChange={(v) => update("bankAccountType", v as "SAVINGS" | "CURRENT")}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CURRENT">Current account</SelectItem>
                          <SelectItem value="SAVINGS">Savings account</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bank-ifsc">IFSC code</Label>
                      <Input
                        id="bank-ifsc"
                        value={form.bankIfsc}
                        maxLength={11}
                        onChange={(e) => update("bankIfsc", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                        placeholder="e.g. HDFC0001234"
                        className="font-mono uppercase"
                      />
                      {form.bankIfsc.trim().length > 0 && !isIfscValid && (
                        <p className="text-xs text-destructive">Enter a valid 11-character IFSC code (e.g. HDFC0001234).</p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="bank-account-number">Account number</Label>
                      <Input
                        id="bank-account-number"
                        inputMode="numeric"
                        maxLength={18}
                        value={form.bankAccountNumber}
                        onChange={(e) => update("bankAccountNumber", e.target.value.replace(/\D/g, ""))}
                        placeholder="9 to 18 digit account number"
                        className="font-mono"
                      />
                      {cleanAccountNumber.length > 0 && !isAccountNumberValid && (
                        <p className="text-xs text-destructive">Account number must be between 9 and 18 digits.</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="bank-confirm-account-number">Confirm account number</Label>
                      <Input
                        id="bank-confirm-account-number"
                        inputMode="numeric"
                        maxLength={18}
                        value={form.bankConfirmAccountNumber}
                        onChange={(e) => update("bankConfirmAccountNumber", e.target.value.replace(/\D/g, ""))}
                        placeholder="Re-enter account number"
                        className="font-mono"
                      />
                      {cleanConfirmAccountNumber.length > 0 && !isAccountNumberMatch && (
                        <p className="text-xs text-destructive">Account numbers do not match.</p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Branch name (optional)"
                      value={form.bankBranch}
                      onChange={(v) => update("bankBranch", v)}
                      placeholder="e.g. Connaught Place, New Delhi"
                    />
                    <div className="space-y-2">
                      <Label htmlFor="bank-upi-id">UPI ID (optional)</Label>
                      <Input
                        id="bank-upi-id"
                        value={form.bankUpiId}
                        onChange={(e) => update("bankUpiId", e.target.value.trim())}
                        placeholder="e.g. yourbusiness@okhdfcbank"
                      />
                      {form.bankUpiId.trim().length > 0 && !isUpiValid && (
                        <p className="text-xs text-destructive">Enter a valid UPI ID (e.g. name@bank).</p>
                      )}
                    </div>
                  </div>
                  {complete.bank && (
                    <div className="flex items-start gap-3 border border-olive/30 bg-olive/10 p-4 text-sm">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-olive" />
                      <div>
                        <p className="font-medium text-foreground">
                          {form.bankName.trim()} · •••• {cleanAccountNumber.slice(-4)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {form.bankAccountHolder.trim()} · {form.bankAccountType === "CURRENT" ? "Current" : "Savings"} · IFSC {cleanIfsc}
                          {form.bankUpiId.trim() ? ` · UPI ${form.bankUpiId.trim()}` : ""}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Button
                      type="button"
                      onClick={() => {
                        if (!form.bankAccountHolder.trim() || !form.bankName.trim()) {
                          setNotice("Please enter both account holder name and bank name.");
                          toast.error("Please enter both account holder name and bank name.");
                          return;
                        }
                        if (!isAccountNumberValid) {
                          setNotice("Please enter a valid 9 to 18 digit bank account number.");
                          toast.error("Please enter a valid 9 to 18 digit bank account number.");
                          return;
                        }
                        if (!isAccountNumberMatch) {
                          setNotice("Account number and confirm account number do not match.");
                          toast.error("Account numbers do not match.");
                          return;
                        }
                        if (!isIfscValid) {
                          setNotice("Please enter a valid 11-character IFSC code (e.g. HDFC0001234).");
                          toast.error("Please enter a valid 11-character IFSC code.");
                          return;
                        }
                        if (!isUpiValid) {
                          setNotice("Please enter a valid UPI ID or leave it blank.");
                          toast.error("Invalid UPI ID format.");
                          return;
                        }
                        try {
                          localStorage.setItem(storageKey, JSON.stringify({ ...form, published }));
                          setSaved(true);
                          setNotice("Bank account details saved locally in this browser.");
                          toast.success("Bank account details saved locally.");
                        } catch {
                          setNotice("This browser could not save bank account details.");
                          toast.error("Could not save bank account details locally.");
                        }
                      }}
                    >
                      <Save className="size-4" /> Save bank details
                    </Button>
                  </div>
                  <InfoNote icon={<Landmark className="size-4" />}>Bank account details are stored locally in your browser preview only and are not transmitted to backend servers.</InfoNote>
                </>}
                {active === "verification" && <>
                  <div className="flex items-start gap-4 border border-border bg-background p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-olive/10 text-olive">
                      {isVendorVerified ? <BadgeCheck className="size-5" /> : <ShieldCheck className="size-5" />}
                    </span>
                    <div>
                      <p className="font-medium">
                        {isVendorVerified ? "GST Verified badge active" : "Ready to publish (GST optional)"}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">
                        {isVendorVerified
                          ? "Verified vendor badge granted — valid 15-character GSTIN added."
                          : "GSTIN is completely optional. You can publish your vendor profile without GST, or add a GSTIN below anytime to display the Verified badge."}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2 border border-border p-4">
                    <Label htmlFor="vendor-gstin">
                      GSTIN <span className="font-normal text-muted-foreground">(optional)</span>
                    </Label>
                    <Input
                      id="vendor-gstin"
                      value={form.gstin}
                      maxLength={15}
                      onChange={(e) => update("gstin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                      placeholder="e.g. 27ABCDE1234F1Z5 (leave blank if not GST registered)"
                      className="font-mono uppercase"
                    />
                    {trimmedGstin.length > 0 && !isValidGstin(trimmedGstin) && (
                      <p className="text-xs text-destructive">
                        Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or leave it blank.
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Optional: vendors registered with a valid GST number automatically receive the Verified badge on Discovery.
                    </p>
                  </div>
                  {isAuthenticated && myVendorQuery.data?.vendor && (
                    myVendorQuery.data.vendor.phoneVerified ? (
                      <div className="border border-border bg-olive/10 p-4 text-sm font-medium text-olive">
                        Phone number verified.
                      </div>
                    ) : (
                    <div className="space-y-3 border border-border p-4">
                      <p className="text-sm font-medium">OTP Verification</p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={otpBusy} onClick={async () => {
                          setOtpBusy(true); setNotice("");
                          try { const res = await workflowApi.requestPhoneOtp(); setNotice(`OTP sent for ${res.phoneNumber}.`); }
                          catch (err) { setNotice(err instanceof Error ? err.message : "Could not send OTP."); }
                          finally { setOtpBusy(false); }
                        }}>Request OTP</Button>
                        <Input value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="6-digit OTP" className="w-36" />
                        <Button type="button" size="sm" disabled={otpBusy || !otpCode.trim()} onClick={async () => {
                          setOtpBusy(true); setNotice("");
                          try { await workflowApi.verifyPhoneOtp(otpCode.trim()); setNotice("Phone verified."); await queryClient.invalidateQueries({ queryKey: ["vendors", "me"] }); }
                          catch (err) { setNotice(err instanceof Error ? err.message : "Invalid OTP."); }
                          finally { setOtpBusy(false); }
                        }}>Verify OTP</Button>
                      </div>
                    </div>
                    )
                  )}
                </>}
              </div>
              {notice && <p role="status" className="mb-5 border border-border bg-muted px-3 py-2.5 text-sm text-muted-foreground">{notice}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5"><Button variant="outline" onClick={() => { setNotice(""); setActive(steps[Math.max(0, activeIndex - 1)]!.id); }} disabled={activeIndex === 0}>Previous</Button><div className="flex gap-2"><Button variant="ghost" onClick={saveDraft}><Save className="size-4" /> Save draft</Button>{activeIndex < steps.length - 1 ? <Button onClick={() => { setNotice(""); setActive(steps[activeIndex + 1]!.id); }}>Continue <ArrowRight className="size-4" /></Button> : <Button onClick={() => void publishProfile()} disabled={savingRemote}><Store className="size-4" /> {savingRemote ? "Saving..." : "Publish profile"}</Button>}</div></div>
            </section>

            <aside className="space-y-4 xl:sticky xl:top-24">
              <div className="overflow-hidden border border-border bg-card shadow-marketplace"><div className="relative h-36 bg-secondary/70"><div className="absolute inset-0 flex items-center justify-center text-primary/50"><Sparkles className="size-8" /></div><div className="absolute -bottom-7 left-5 flex size-14 items-center justify-center rounded-full border-4 border-card bg-primary text-xl font-semibold text-primary-foreground">{form.business.trim().charAt(0) || "Y"}</div></div><div className="px-5 pb-5 pt-10"><div className="flex items-start justify-between gap-2"><div><p className="font-serif text-xl">{form.business || "Your business name"}</p><p className="mt-1 text-xs text-muted-foreground">{form.category || "Service category"}</p></div>{published && <span className="inline-flex items-center gap-1 rounded-full bg-olive/10 px-2 py-1 text-[10px] font-medium text-olive"><Globe2 className="size-3" /> Published</span>}</div><p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" />{form.city || "Your location"}{form.serviceArea ? ` · serves ${form.serviceArea}` : ""}</p><p className="mt-4 line-clamp-3 text-sm leading-5 text-muted-foreground">{form.about || "Your introduction will appear here. Share your approach and the kind of work you love doing."}</p><div className="mt-4 border-t border-border pt-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Starting price</p><p className="mt-1 font-semibold">{form.planPrice && Number(form.planPrice) > 0 ? formatRupees(Number(form.planPrice)) : "Add a service plan"}</p><p className="mt-2 text-xs text-muted-foreground">{form.planName || "Plan name"}</p></div><div className={`mt-4 flex items-center gap-2 border-t border-border pt-4 text-xs ${isVendorVerified ? "font-medium text-olive" : "text-muted-foreground"}`}><BadgeCheck className={`size-4 ${isVendorVerified ? "text-olive" : "text-muted-foreground"}`} /> {isVendorVerified ? "GST Verified badge" : isPhoneVerified ? "Phone verified · GST optional" : "GST optional · Ready to publish"}</div><Button type="button" variant="outline" className="mt-4 w-full" asChild><a href="/vendor/profile"><Eye className="size-4" /> Preview profile</a></Button></div></div>
              <div className="border border-border bg-secondary/35 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Ready to publish?</p><p className="mt-2 text-sm leading-5 text-muted-foreground">At minimum, add your business contact, a service area and one priced service plan. Verification can be completed separately.</p><div className="mt-3 space-y-2">{(["business", "services", "plans"] as const).map((id) => { const label = steps.find((step) => step.id === id)?.label; return <p key={id} className="flex items-center gap-2 text-xs"><span className={`flex size-4 items-center justify-center rounded-full ${complete[id] ? "bg-olive text-white" : "border border-border text-muted-foreground"}`}>{complete[id] ? <Check className="size-3" /> : <span className="size-1 rounded-full bg-current" />}</span>{label}</p>; })}</div><button type="button" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary" onClick={publishProfile}>Review publishing requirements <ChevronRight className="size-3.5" /></button></div>
              <p className="flex items-start gap-2 px-1 text-[11px] leading-4 text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />{" "}
                {isAuthenticated
                  ? "Your studio changes sync with your BookMyVendor account when you publish."
                  : "Preview data is stored only in this browser. Sign in to publish to BookMyVendor."}
              </p>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string }) {
  const id = label.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>;
}
function InfoNote({ children, icon }: { children: string; icon: ReactNode }) {
  return <div className="flex items-start gap-2.5 border border-border bg-secondary/30 px-3 py-3 text-xs leading-5 text-muted-foreground">{icon}<span>{children}</span></div>;
}
