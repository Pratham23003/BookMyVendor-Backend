import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, Heart, MapPin, MessageCircle, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { mapPublicProfileToVendor, marketplaceApi } from "@/lib/marketplace-api";
import { formatRupees, vendors } from "@/lib/marketplace-data";
import { workflowApi } from "@/lib/workflow-api";

export const Route = createFileRoute("/vendors/$vendorId")({
  head: ({ params }) => {
    const vendor = vendors.find((item) => item.id === params.vendorId);
    const title = vendor ? `${vendor.name} | ${vendor.category} | BookMyVendor` : "Vendor profile | BookMyVendor";
    const description = vendor ? `${vendor.description} ${vendor.location}.` : "Explore event professional profiles on BookMyVendor.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: VendorProfilePage,
});

function VendorProfilePage() {
  const { vendorId } = Route.useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [saved, setSaved] = useState(false);
  const [showEnquiryForm, setShowEnquiryForm] = useState(false);
  const [enquiryNotice, setEnquiryNotice] = useState("");
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const staticFallback = vendors.find((item) => item.id === vendorId);

  const profileQuery = useQuery({
    queryKey: ["vendors", "detail", vendorId],
    queryFn: () => marketplaceApi.getVendorProfile(vendorId),
    retry: false,
  });

  if (profileQuery.isLoading && !staticFallback) {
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
    : staticFallback;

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
      setEnquiryNotice("This is a sample vendor preview. Connect the backend to send live enquiries.");
      return;
    }
    const fd = new FormData(event.currentTarget);
    const eventType = String(fd.get("eventType") ?? "").trim();
    const eventDate = String(fd.get("eventDate") ?? "").trim();
    const eventCity = String(fd.get("eventCity") ?? "").trim();
    const requirements = String(fd.get("requirements") ?? "").trim();
    if (!eventType || !eventDate || !eventCity || !requirements) {
      setEnquiryNotice("Please complete all enquiry fields.");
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

    setSubmittingEnquiry(true);
    try {
      const enquiry = await workflowApi.createEnquiry({
        vendorId: liveVendorId,
        eventType,
        eventStartAt: new Date(`${eventDate}T10:00:00Z`).toISOString(),
        eventLocation: eventCity,
        eventCity,
        eventState: profileQuery.data?.state || eventCity,
        requirements,
      });
      await workflowApi.getOrCreateConversation(enquiry.id);
      await navigate({ to: "/messages" });
    } catch (err) {
      setEnquiryNotice(err instanceof Error ? err.message : "Could not send enquiry.");
    } finally {
      setSubmittingEnquiry(false);
    }
  }

  const [cover, detail, final] = vendor.gallery;

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
        <Link to="/explore" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="size-4" /> Back to vendors</Link>
        <section className="mt-5 grid gap-2 overflow-hidden sm:grid-cols-[1.7fr_0.9fr] sm:grid-rows-2 sm:aspect-[2.4/1]">
          <img src={cover ?? vendor.cover} alt={`${vendor.name} portfolio`} className="min-h-[250px] w-full object-cover sm:row-span-2" />
          <img src={detail ?? vendor.cover} alt={`${vendor.name} event detail`} className="hidden size-full object-cover sm:block" />
          <img src={final ?? vendor.cover} alt={`${vendor.name} celebration detail`} className="hidden size-full object-cover sm:block" />
        </section>

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">{vendor.category}</p>
                <h1 className="mt-2 font-serif text-4xl font-medium sm:text-5xl">{vendor.name}</h1>
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{vendor.location}</span><span className="inline-flex items-center gap-1.5"><Star className="size-4 fill-accent text-accent" /><strong className="text-foreground">{vendor.rating.toFixed(1)}</strong> ({vendor.reviewCount} reviews)</span></p>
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
              <div className="flex items-center gap-3"><span className="flex size-12 items-center justify-center rounded-full bg-secondary font-serif text-xl text-secondary-foreground">{vendor.name.slice(0, 1)}</span><div><p className="font-semibold">{vendor.name}</p><p className="text-sm text-muted-foreground">Independent event professional</p></div><BadgeCheck className="ml-auto size-5 text-olive" /></div>
              <h2 className="mt-7 font-serif text-2xl">A little about us</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">{vendor.about}</p>
            </section>

            <section className="border-b border-border py-7">
              <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Selected work</p><h2 className="mt-1 font-serif text-2xl">Made with care.</h2></div><span className="text-xs text-muted-foreground">Portfolio preview</span></div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">{vendor.gallery.map((image, index) => <img key={`${vendor.id}-${image}`} src={image} alt={`${vendor.name} portfolio work ${index + 1}`} className="aspect-[1.2/1] w-full object-cover" />)}</div>
            </section>

            <section className="py-7">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Ways we can help</p><h2 className="mt-1 font-serif text-2xl">Services & starting prices</h2></div><p className="text-xs text-muted-foreground">Final quotes depend on your plans.</p></div>
              <div className="mt-4 divide-y divide-border border-y border-border">{vendor.services.map((service) => <div key={service.name} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-medium">{service.name}</h3><p className="mt-1 text-sm text-muted-foreground">{service.detail}</p></div><span className="shrink-0 text-sm font-semibold">{service.price}</span></div>)}</div>
            </section>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <div className="border border-border bg-card p-5 shadow-marketplace sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Make an enquiry</p>
              <p className="mt-2 font-serif text-2xl">Start a conversation.</p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Share a few details about your day. You can review a quote before deciding.</p>
              <div className="my-5 border-y border-border py-4"><span className="text-xs text-muted-foreground">Starting from</span><p className="mt-1 text-2xl font-semibold">{formatRupees(vendor.price)}</p><p className="mt-1 text-xs text-muted-foreground">Every celebration is different.</p></div>
              {vendor.available ? <span className="mb-4 inline-flex items-center gap-2 text-sm text-olive"><span className="size-2 rounded-full bg-success" /> Open to enquiries</span> : <span className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground">Availability is limited</span>}
              {!showEnquiryForm ? (
                <Button type="button" className="h-11 w-full" onClick={() => setShowEnquiryForm(true)}>
                  Contact vendor <MessageCircle className="size-4" />
                </Button>
              ) : (
                <form className="space-y-3 border-t border-border pt-4" onSubmit={(e) => void submitEnquiry(e)}>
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
                    <Label htmlFor="enq-city">City</Label>
                    <Input id="enq-city" name="eventCity" placeholder="Mumbai" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="enq-req">Requirements</Label>
                    <Textarea id="enq-req" name="requirements" rows={3} minLength={10} placeholder="Tell the vendor what you need (at least 10 characters)…" required />
                  </div>
                  {enquiryNotice && <p className="text-xs text-destructive">{enquiryNotice}</p>}
                  <Button type="submit" className="h-10 w-full" disabled={submittingEnquiry}>
                    {submittingEnquiry ? "Sending..." : "Send enquiry"}
                  </Button>
                </form>
              )}
              <p className="mt-3 text-center text-xs text-muted-foreground">No event plan needed to get started.</p>
            </div>
            <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground"><BadgeCheck className="size-4 text-olive" /> You choose whether to move forward.</p>
          </aside>
        </div>
      </main>
      <div className="mt-10"><SiteFooter /></div>
    </div>
  );
}