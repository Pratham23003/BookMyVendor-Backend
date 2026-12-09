import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, CalendarCheck2, Heart, MapPin, MessageCircle, Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { mapPublicProfileToVendor, marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees, formatVendorRating, hasVendorRating } from "@/lib/marketplace-data";
import { workflowApi } from "@/lib/workflow-api";

export const Route = createFileRoute("/vendors/$vendorId")({
  head: () => ({
    meta: [
      { title: "Vendor profile | BookMyVendor" },
      { name: "description", content: "Explore event professional profiles on BookMyVendor." },
      { property: "og:title", content: "Vendor profile | BookMyVendor" },
      { property: "og:description", content: "Explore event professional profiles on BookMyVendor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VendorProfilePage,
});

function VendorProfilePage() {
  const { vendorId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [saved, setSaved] = useState(false);
  const [showEnquiryForm, setShowEnquiryForm] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [enquiryNotice, setEnquiryNotice] = useState("");
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [bookingSent, setBookingSent] = useState(false);

  const profileQuery = useQuery({
    queryKey: ["vendors", "detail", vendorId],
    queryFn: () => marketplaceApi.getVendorProfile(vendorId),
    retry: false,
  });

  const reviewsQuery = useQuery({
    queryKey: ["vendor-reviews", vendorId],
    queryFn: () => workflowApi.listVendorReviews(vendorId, { limit: 10 }),
    retry: false,
  });

  if (profileQuery.isLoading) {
    return (
      <div>
        <SiteHeader />
        <main className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12">
          <div className="h-[360px] animate-pulse border border-border bg-muted/40" />
        </main>
        <SiteFooter />
      </div>
    );
  }

  const vendor = profileQuery.data
    ? mapPublicProfileToVendor(profileQuery.data)
    : undefined;

  if (!vendor) {
    return <main className="flex min-h-screen flex-col items-center justify-center px-5 text-center"><h1 className="font-serif text-4xl">We couldn't find that profile.</h1><Button className="mt-5" asChild><Link to="/explore">Explore vendors</Link></Button></main>;
  }

  const liveVendorId = profileQuery.data?.id;

  async function toggleSaved() {
    if (!liveVendorId || !isAuthenticated) {
      setSaved((prev) => !prev);
      return;
    }
    try {
      if (saved) {
        await workflowApi.unsaveVendor(liveVendorId);
        setSaved(false);
      } else {
        await workflowApi.saveVendor(liveVendorId);
        setSaved(true);
      }
    } catch {
      /* Keep UI state on transient error */
    }
  }

  async function submitEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnquiryNotice("");
    if (!isAuthenticated) {
      await navigate({ to: "/login" });
      return;
    }
    if (!liveVendorId) {
      setEnquiryNotice("This is a sample vendor preview. Select a live vendor from Explore to submit a booking request.");
      return;
    }
    const fd = new FormData(event.currentTarget);
    const eventType = String(fd.get("eventType") ?? "").trim();
    const eventDate = String(fd.get("eventDate") ?? "").trim();
    const eventLocation = String(fd.get("eventLocation") ?? "").trim();
    const eventCity = String(fd.get("eventCity") ?? "").trim();
    const eventState = String(fd.get("eventState") ?? "").trim() || profileQuery.data?.state || eventCity;
    const budgetRaw = String(fd.get("budgetInr") ?? "").trim();
    const requirements = String(fd.get("requirements") ?? "").trim();
    if (!eventType || !eventDate || !eventLocation || !eventCity || !requirements) {
      setEnquiryNotice("Please complete all required booking fields.");
      return;
    }
    if (requirements.length < 10) {
      setEnquiryNotice("Please describe your event requirements in at least 10 characters.");
      return;
    }
    const startDate = new Date(`${eventDate}T10:00:00Z`);
    if (Number.isNaN(startDate.getTime()) || startDate.getTime() <= Date.now()) {
      setEnquiryNotice("Please choose a future event date.");
      return;
    }
    const parsedBudget = Number(budgetRaw);
    const budgetMinor =
      budgetRaw && Number.isFinite(parsedBudget) && parsedBudget > 0
        ? Math.round(parsedBudget * 100)
        : undefined;

    setSubmittingEnquiry(true);
    try {
      const enquiry = await workflowApi.createEnquiry({
        vendorId: liveVendorId,
        ...(selectedServiceId && selectedServiceId !== "general" ? { serviceId: selectedServiceId } : {}),
        eventType,
        eventStartAt: startDate.toISOString(),
        eventLocation,
        eventCity,
        eventState,
        requirements,
        ...(budgetMinor ? { budgetMinor } : {}),
      });
      await workflowApi.getOrCreateConversation(enquiry.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", "consumer"] }),
      ]);
      setBookingSent(true);
      setShowEnquiryForm(false);
      toast.success("Booking request sent! Track it in Bookings or chat in Messages.", { duration: 4000 });
    } catch (err) {
      setEnquiryNotice(err instanceof Error ? err.message : "Could not send booking request.");
    } finally {
      setSubmittingEnquiry(false);
    }
  }

  function startServiceBooking(serviceId?: string) {
    if (serviceId) setSelectedServiceId(serviceId);
    setBookingSent(false);
    setShowEnquiryForm(true);
    document.getElementById("booking-panel")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const [cover, detail, final] = vendor.gallery;

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
        <Link to="/explore" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="size-4" /> Back to vendors</Link>
        <section className={`mt-5 grid gap-2 overflow-hidden ${vendor.gallery.length >= 3 ? "sm:grid-cols-[1.7fr_0.9fr] sm:grid-rows-2 sm:aspect-[2.4/1]" : vendor.gallery.length === 2 ? "sm:grid-cols-2 sm:aspect-[2.4/1]" : "sm:aspect-[2.4/1]"}`}>
          <img src={cover ?? vendor.cover} alt={`${vendor.name} portfolio`} className={`min-h-[250px] w-full object-cover ${vendor.gallery.length >= 3 ? "sm:row-span-2" : "sm:h-full"}`} />
          {detail && <img src={detail} alt={`${vendor.name} event detail`} className="hidden size-full object-cover sm:block" />}
          {final && <img src={final} alt={`${vendor.name} celebration detail`} className="hidden size-full object-cover sm:block" />}
        </section>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">{vendor.category}</p>
                <h1 className="mt-2 font-serif text-4xl font-medium sm:text-5xl">{vendor.name}</h1>
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{vendor.location}</span>
                  {(() => {
                    const effectiveCount = reviewsQuery.data?.summary.totalReviews ?? vendor.reviewCount;
                    const effectiveAvg = reviewsQuery.data?.summary.averageRating ?? vendor.rating;
                    const isRated = hasVendorRating(effectiveAvg, effectiveCount);
                    return (
                      <span className="inline-flex items-center gap-1.5">
                        <Star className={`size-4 ${isRated ? "fill-accent text-accent" : "text-muted-foreground/50"}`} />
                        {isRated ? (
                          <>
                            <strong className="text-foreground">{formatVendorRating(effectiveAvg, effectiveCount)}</strong> ({effectiveCount} {effectiveCount === 1 ? "review" : "reviews"})
                          </>
                        ) : (
                          <span>No rating</span>
                        )}
                      </span>
                    );
                  })()}
                </p>
              </div>
              <Button
                variant="outline"
                size="icon"
                aria-label={saved ? `Remove ${vendor.name} from saved vendors` : `Save ${vendor.name}`}
                aria-pressed={saved}
                onClick={() => void toggleSaved()}
              >
                <Heart className={`size-4 ${saved ? "fill-primary text-primary" : ""}`} />
              </Button>
            </div>

            <section className="border-b border-border py-7">
              <div className="flex items-center gap-3"><span className="flex size-12 items-center justify-center rounded-full bg-secondary font-serif text-xl text-secondary-foreground">{vendor.name.slice(0, 1)}</span><div><p className="font-semibold">{vendor.name}</p><p className="text-sm text-muted-foreground">Independent event professional</p></div>{vendor.verified && <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-olive/10 px-2.5 py-1 text-xs font-medium text-olive"><BadgeCheck className="size-4" /> Verified</span>}</div>
              <h2 className="mt-7 font-serif text-2xl">A little about us</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">{vendor.about}</p>
            </section>

            <section className="border-b border-border py-7">
              <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Selected work</p><h2 className="mt-1 font-serif text-2xl">Made with care.</h2></div><span className="text-xs text-muted-foreground">Portfolio preview</span></div>
              {vendor.gallery.length > 0 ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-3">{vendor.gallery.map((image, index) => <img key={`${vendor.id}-${image}`} src={image} alt={`${vendor.name} portfolio work ${index + 1}`} className="aspect-[1.2/1] w-full object-cover" />)}</div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">No portfolio photos uploaded yet.</p>
              )}
            </section>

            <section className="py-7">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Ways we can help</p><h2 className="mt-1 font-serif text-2xl">Services & starting prices</h2></div><p className="text-xs text-muted-foreground">Select a package to request booking & quote.</p></div>
              <div className="mt-4 divide-y divide-border border-y border-border">
                {profileQuery.data?.services?.length ? (
                  profileQuery.data.services.map((service) => (
                    <div key={service.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="font-medium">{service.name}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{service.description}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold">From {formatRupees(Math.round(service.startingPriceMinor / 100))}</span>
                        <Button type="button" size="sm" variant="outline" onClick={() => startServiceBooking(service.id)}>
                          Book
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  vendor.services.map((service) => (
                    <div key={service.name} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="font-medium">{service.name}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{service.detail}</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold">{service.price}</span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="border-t border-border py-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Client feedback</p>
                  <h2 className="mt-1 font-serif text-2xl">Ratings &amp; reviews</h2>
                </div>
                {(() => {
                  const effectiveCount = reviewsQuery.data?.summary.totalReviews ?? vendor.reviewCount;
                  const effectiveAvg = reviewsQuery.data?.summary.averageRating ?? vendor.rating;
                  const isRated = hasVendorRating(effectiveAvg, effectiveCount);
                  return (
                    <div className="flex items-center gap-1.5 text-sm">
                      <Star className={`size-4 ${isRated ? "fill-accent text-accent" : "text-muted-foreground/50"}`} />
                      {isRated ? (
                        <>
                          <span className="font-semibold">
                            {formatVendorRating(effectiveAvg, effectiveCount)} / 5
                          </span>
                          <span className="text-muted-foreground">
                            ({effectiveCount} {effectiveCount === 1 ? "review" : "reviews"})
                          </span>
                        </>
                      ) : (
                        <span className="font-medium text-muted-foreground">No rating</span>
                      )}
                    </div>
                  );
                })()}
              </div>
              {reviewsQuery.isLoading ? (
                <div className="mt-4 h-24 animate-pulse border border-border bg-muted/30" />
              ) : (reviewsQuery.data?.items ?? []).length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  No verified client reviews yet. Complete a booking with {vendor.name} to leave the first rating.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {(reviewsQuery.data?.items ?? []).map((rev) => (
                    <article key={rev.id} className="border border-border bg-card p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`size-3.5 ${idx < rev.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"}`}
                            />
                          ))}
                          <span className="ml-1.5 text-xs font-semibold">{rev.rating}/5</span>
                          {rev.title && <span className="ml-2 text-sm font-medium text-foreground">· {rev.title}</span>}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {rev.consumer?.name ?? "Verified client"} · {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{rev.comment}</p>
                      {rev.vendorReply && (
                        <p className="mt-2 border-l-2 border-primary pl-3 text-xs text-muted-foreground">
                          <strong className="text-foreground">Vendor reply:</strong> {rev.vendorReply}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside id="booking-panel" className="lg:sticky lg:top-24 lg:self-start">
            <div className="border border-border bg-card p-5 shadow-marketplace sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Book this vendor</p>
              <p className="mt-2 font-serif text-2xl">Request booking & quote.</p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Share your event details to receive an itemized quote and confirm your booking with protected advance payment.</p>
              <div className="my-5 border-y border-border py-4"><span className="text-xs text-muted-foreground">Starting from</span><p className="mt-1 text-2xl font-semibold">{formatRupees(vendor.price)}</p><p className="mt-1 text-xs text-muted-foreground">Final price confirmed in your quotation.</p></div>
              {vendor.available ? <span className="mb-4 inline-flex items-center gap-2 text-sm text-olive"><span className="size-2 rounded-full bg-success" /> Open to bookings & enquiries</span> : <span className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground">Availability is limited</span>}
              {bookingSent ? (
                <div className="space-y-3 border-t border-border pt-4">
                  <p className="text-sm font-medium text-foreground">Booking request sent to {vendor.name}.</p>
                  <p className="text-xs text-muted-foreground">You can chat directly with the vendor or review quotes and payment status in Bookings.</p>
                  <div className="grid gap-2">
                    <Button className="w-full" asChild>
                      <Link to="/bookings"><CalendarCheck2 className="size-4" /> View in Bookings</Link>
                    </Button>
                    <Button variant="outline" className="w-full" asChild>
                      <Link to="/messages"><MessageCircle className="size-4" /> Open Messages</Link>
                    </Button>
                  </div>
                </div>
              ) : !showEnquiryForm ? (
                <div className="space-y-2.5">
                  <Button type="button" className="h-11 w-full" onClick={() => setShowEnquiryForm(true)}>
                    <CalendarCheck2 className="size-4" /> Request booking / quote
                  </Button>
                </div>
              ) : (
                <form className="space-y-3 border-t border-border pt-4" onSubmit={(e) => void submitEnquiry(e)}>
                  {profileQuery.data?.services?.length ? (
                    <div className="space-y-1">
                      <Label>Service package</Label>
                      <Select value={selectedServiceId || "general"} onValueChange={setSelectedServiceId}>
                        <SelectTrigger className="h-10">
                          <SelectValue placeholder="Choose a package (optional)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general">Custom / General event package</SelectItem>
                          {profileQuery.data.services.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name} ({formatRupees(Math.round(s.startingPriceMinor / 100))})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <Label htmlFor="enq-type">Event type</Label>
                    <Input id="enq-type" name="eventType" placeholder="Wedding, Reception, Corporate" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="enq-date">Event date</Label>
                    <Input
                      id="enq-date"
                      name="eventDate"
                      type="date"
                      min={new Date(Date.now() + 86_400_000).toISOString().split("T")[0]}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="enq-location">Venue / Location</Label>
                    <Input id="enq-location" name="eventLocation" placeholder="Hotel Taj Lands End, Bandra" required />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="enq-city">City</Label>
                      <Input id="enq-city" name="eventCity" defaultValue={profileQuery.data?.city || ""} placeholder="Mumbai" required />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="enq-state">State</Label>
                      <Input id="enq-state" name="eventState" defaultValue={profileQuery.data?.state || ""} placeholder="Maharashtra" required />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="enq-budget">Estimated budget (INR, optional)</Label>
                    <Input id="enq-budget" name="budgetInr" type="number" min={500} step={500} placeholder="e.g. 50000" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="enq-req">Requirements</Label>
                    <Textarea id="enq-req" name="requirements" rows={3} minLength={10} placeholder="Share guest count, timings, and what you need (at least 10 characters)…" required />
                  </div>
                  {enquiryNotice && <p className="text-xs text-destructive">{enquiryNotice}</p>}
                  <Button type="submit" className="h-10 w-full" disabled={submittingEnquiry}>
                    {submittingEnquiry ? "Sending request..." : "Send booking request"}
                  </Button>
                </form>
              )}
              <p className="mt-3 text-center text-xs text-muted-foreground">1. Request · 2. Review quote · 3. Confirm & pay advance</p>
            </div>
            <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground"><BadgeCheck className="size-4 text-olive" /> You choose whether to move forward.</p>
          </aside>
        </div>
      </main>
      <div className="mt-10"><SiteFooter /></div>
    </div>
  );
}