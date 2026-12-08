import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Store } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { AUTH_QUERY_KEY, useAuth } from "@/hooks/use-auth";
import { refreshSession } from "@/hooks/use-session";
import { isValidGstin, onboardVendor } from "@/lib/api";
import { ApiClientError } from "@/lib/api-client";
import { marketplaceApi } from "@/lib/marketplace-api";
import { vendorCategories } from "@/lib/marketplace-data";

const studioDraftKey = "bookmyvendor-vendor-setup-preview";

export const Route = createFileRoute("/vendor/onboarding")({
  head: () => ({
    meta: [
      { title: "Complete Vendor Setup | BookMyVendor" },
      { name: "description", content: "Complete your vendor business details after Google sign-in." },
    ],
  }),
  component: VendorOnboardingPage,
});

function VendorOnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [gstin, setGstin] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [about, setAbout] = useState("");
  const [planName, setPlanName] = useState("");
  const [planPrice, setPlanPrice] = useState("");
  const [planDetails, setPlanDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");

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

  useEffect(() => {
    if (!user) return;
    setOwnerName((prev) => prev || user.name || "");
    setContactEmail((prev) => prev || user.email || "");
  }, [user]);

  const hasVendorRole = user?.roles?.some((r) => String(r).toUpperCase() === "VENDOR") ?? false;
  const alreadyHasVendor = hasVendorRole || Boolean(myVendorQuery.data?.vendor);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    const trimmedBusiness = businessName.trim();
    const trimmedEmail = contactEmail.trim();
    const trimmedPhone = phoneNumber.trim();
    const trimmedCity = city.trim();
    const trimmedState = stateName.trim() || trimmedCity;
    const trimmedPostal = postalCode.trim() || "110001";
    const trimmedAddress = addressLine.trim();
    const trimmedAbout = about.trim();
    const trimmedGstin = gstin.trim().toUpperCase();

    if (trimmedGstin && !isValidGstin(trimmedGstin)) {
      setNotice("Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or leave it blank.");
      return;
    }

    if (trimmedBusiness.length < 2) {
      setNotice("Business name must be at least 2 characters.");
      return;
    }
    if (!category) {
      setNotice("Please choose your primary service category.");
      return;
    }
    if (trimmedPhone.length < 7) {
      setNotice("Please enter a valid phone number.");
      return;
    }
    if (trimmedAddress.length < 5) {
      setNotice("Service address / area must be at least 5 characters.");
      return;
    }
    if (trimmedAbout.length < 20) {
      setNotice("Please write at least 20 characters describing your work.");
      return;
    }

    setSubmitting(true);
    try {
      try {
        await onboardVendor({
          businessName: trimmedBusiness,
          description: trimmedAbout,
          contactEmail: trimmedEmail,
          phoneNumber: trimmedPhone,
          addressLine: trimmedAddress,
          city: trimmedCity,
          state: trimmedState,
          postalCode: trimmedPostal,
          country: "India",
          ...(trimmedGstin ? { gstin: trimmedGstin } : {}),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (!msg.toLowerCase().includes("already owns a vendor")) {
          throw err;
        }
      }

      if (planName.trim() && Number(planPrice) > 0) {
        try {
          const [catsRes, servicesRes] = await Promise.all([
            marketplaceApi.listCategories(),
            marketplaceApi.listMyServices().catch(() => ({ services: [] })),
          ]);
          if ((servicesRes.services ?? []).length === 0 && catsRes.categories.length > 0) {
            const lowerCat = category.toLowerCase();
            const matched =
              catsRes.categories.find(
                (c) =>
                  c.name.toLowerCase() === lowerCat ||
                  c.slug.toLowerCase() === lowerCat ||
                  lowerCat.includes(c.name.toLowerCase().split(" ")[0] ?? ""),
              ) ?? catsRes.categories[0]!;
            const detailsText =
              planDetails.trim().length >= 10
                ? planDetails.trim()
                : `${planName.trim()} — ${planDetails.trim() || "Full event service package"}`.padEnd(10, ".");
            await marketplaceApi.createMyService({
              categoryId: matched.id,
              name: planName.trim(),
              description: detailsText,
              startingPriceMinor: Math.max(100, Math.round(Number(planPrice) * 100)),
              pricingDescription: "per-event",
            });
          }
        } catch {
          /* Service can still be added or adjusted inside Vendor Studio */
        }
      }

      try {
        localStorage.setItem(
          studioDraftKey,
          JSON.stringify({
            owner: ownerName.trim() || user?.name || "",
            business: trimmedBusiness,
            email: trimmedEmail,
            phone: trimmedPhone,
            category,
            city: `${trimmedCity}, ${trimmedState}`,
            serviceArea: trimmedAddress,
            about: trimmedAbout,
            planName: planName.trim(),
            planPrice: planPrice.trim(),
            planDetails: planDetails.trim(),
            priceBasis: "per-event",
            gstin: gstin.trim(),
            published: true,
          }),
        );
      } catch {
        /* Ignore storage errors */
      }

      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      await refreshSession();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["vendors", "me"] }),
      ]);

      toast.success("Vendor account created! Redirecting to Vendor Studio.", { duration: 3500 });
      void navigate({ to: "/vendor/dashboard" });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not complete vendor registration.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto min-h-[75vh] max-w-3xl px-5 py-10 sm:px-8">
        {authLoading || (isAuthenticated && myVendorQuery.isLoading) ? (
          <div className="h-[340px] animate-pulse border border-border bg-muted/40" />
        ) : !isAuthenticated ? (
          <div className="border border-border bg-card p-8 text-center shadow-marketplace">
            <Store className="mx-auto size-9 text-primary" />
            <h1 className="mt-4 font-serif text-3xl font-medium">Sign in as a vendor first</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Please sign up or continue with Google from the vendor join page to create your business profile.
            </p>
            <Button className="mt-6" asChild>
              <Link to="/join/vendor">Go to Vendor Sign Up</Link>
            </Button>
          </div>
        ) : alreadyHasVendor ? (
          <div className="border border-border bg-card p-8 text-center shadow-marketplace">
            <CheckCircle2 className="mx-auto size-10 text-olive" />
            <h1 className="mt-4 font-serif text-3xl font-medium">Your vendor account is already active</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Manage your services, portfolio, verification, and availability from Vendor Studio.
            </p>
            <Button className="mt-6" asChild>
              <Link to="/vendor/dashboard">
                Open Vendor Studio <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <section className="border border-border bg-card p-6 shadow-marketplace sm:p-8">
            <div className="border-b border-border pb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Vendor Registration · Google Sign-In
              </p>
              <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">
                Complete your vendor profile
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                You signed in as <strong className="text-foreground">{user?.email}</strong>. Fill in your business details below to activate your BookMyVendor studio.
              </p>
            </div>

            <form className="mt-6 space-y-5" onSubmit={(e) => void handleSubmit(e)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="vo-owner">Owner / contact name</Label>
                  <Input
                    id="vo-owner"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your full name"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-business">Business / studio name</Label>
                  <Input
                    id="vo-business"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Studio Bloom Events"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="vo-email">Business contact email</Label>
                  <Input
                    id="vo-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-phone">Phone number</Label>
                  <Input
                    id="vo-phone"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Primary service category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger aria-label="Primary service category" className="h-10">
                      <SelectValue placeholder="Choose a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {vendorCategories.map((item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-gstin">
                    GSTIN <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="vo-gstin"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="e.g. 27ABCDE1234F1Z5"
                    maxLength={15}
                    className="uppercase"
                  />
                  <p className="text-xs text-muted-foreground">
                    Only vendors registering with a valid GST number receive the Verified badge.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="vo-city">City</Label>
                  <Input
                    id="vo-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Ludhiana"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-state">State</Label>
                  <Input
                    id="vo-state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g. Punjab"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-pin">Postal code</Label>
                  <Input
                    id="vo-pin"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="e.g. 141001"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="vo-address">Business address / service area</Label>
                <Input
                  id="vo-address"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Street address, studio locality, or service cities"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="vo-about">About your business &amp; work (min 20 chars)</Label>
                <Textarea
                  id="vo-about"
                  rows={4}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Tell clients about your experience, style, team, and event specialties..."
                  required
                />
              </div>

              <div className="space-y-4 border-t border-border pt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  First Service Package (Optional — can also be added in Studio)
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="vo-plan-name">Service / package name</Label>
                    <Input
                      id="vo-plan-name"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="e.g. Full Wedding Coverage"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vo-plan-price">Starting price (₹)</Label>
                    <Input
                      id="vo-plan-price"
                      type="number"
                      min={100}
                      value={planPrice}
                      onChange={(e) => setPlanPrice(e.target.value)}
                      placeholder="e.g. 45000"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vo-plan-details">Package details</Label>
                  <Textarea
                    id="vo-plan-details"
                    rows={2}
                    value={planDetails}
                    onChange={(e) => setPlanDetails(e.target.value)}
                    placeholder="What is included in this package?"
                  />
                </div>
              </div>

              {notice && (
                <p role="status" className="border border-border bg-muted px-3 py-2.5 text-sm text-destructive">
                  {notice}
                </p>
              )}

              <Button type="submit" disabled={submitting} className="h-12 w-full">
                {submitting ? "Creating vendor account..." : "Create Vendor Account & Open Studio"}
                <ArrowRight className="size-4" />
              </Button>
            </form>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
