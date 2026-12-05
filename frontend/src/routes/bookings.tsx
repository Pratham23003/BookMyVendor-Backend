import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck2, Check, MessageCircle, Send, Star, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BookingPaymentPanel } from "@/components/marketplace/booking-payment-panel";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { formatMinorInr, workflowApi, type BookingDto, type EnquiryDto } from "@/lib/workflow-api";

export const Route = createFileRoute("/bookings")({
  head: () => ({
    meta: [
      { title: "Bookings & Quotations | BookMyVendor" },
      { name: "description", content: "Review quotations, manage bookings, and track payments." },
    ],
  }),
  component: BookingsPage,
});

function BookingsPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [actionNotice, setActionNotice] = useState("");
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [quoteEnquiryId, setQuoteEnquiryId] = useState<string | null>(null);
  const [quotePolicy, setQuotePolicy] = useState<"FLEXIBLE" | "MODERATE" | "STRICT">("MODERATE");
  const [sendingQuote, setSendingQuote] = useState(false);

  const isVendor = Boolean(user?.roles?.some((r) => String(r).toUpperCase() === "VENDOR"));

  const enquiriesQuery = useQuery({
    queryKey: ["enquiries", isVendor],
    queryFn: async () => {
      const consumerRes = await workflowApi.listConsumerEnquiries();
      if (!isVendor) return consumerRes;
      try {
        const vendorRes = await workflowApi.listVendorEnquiries();
        const byId = new Map<string, EnquiryDto>();
        for (const item of [...consumerRes.items, ...vendorRes.items]) {
          byId.set(item.id, item);
        }
        return { items: Array.from(byId.values()) };
      } catch {
        return consumerRes;
      }
    },
    enabled: isAuthenticated,
    retry: false,
  });

  const quotationsQuery = useQuery({
    queryKey: ["quotations"],
    queryFn: () => workflowApi.listQuotations(),
    enabled: isAuthenticated,
    retry: false,
  });

  const bookingsQuery = useQuery({
    queryKey: ["bookings", isVendor],
    queryFn: async () => {
      const consumerRes = await workflowApi.listBookings();
      if (!isVendor) return consumerRes;
      try {
        const vendorRes = await workflowApi.listVendorBookings();
        const byId = new Map<string, BookingDto>();
        for (const item of [...consumerRes.items, ...vendorRes.items]) {
          byId.set(item.id, item);
        }
        return { items: Array.from(byId.values()) };
      } catch {
        return consumerRes;
      }
    },
    enabled: isAuthenticated,
    retry: false,
  });

  async function runAction(fn: () => Promise<unknown>, successMessage: string) {
    setActionNotice("");
    try {
      await fn();
      setActionNotice(successMessage);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
        queryClient.invalidateQueries({ queryKey: ["quotations"] }),
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
      ]);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Action failed.");
    }
  }

  const reviewMutation = useMutation({
    mutationFn: (payload: { bookingId: string; rating: number; title?: string | undefined; comment: string }) =>
      workflowApi.createReview(payload.bookingId, {
        rating: payload.rating,
        ...(payload.title ? { title: payload.title } : {}),
        comment: payload.comment,
      }),
    onSuccess: async () => {
      setReviewBookingId(null);
      setActionNotice("Review submitted.");
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err) => {
      setActionNotice(err instanceof Error ? err.message : "Could not submit review.");
    },
  });

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewBookingId) return;
    const fd = new FormData(event.currentTarget);
    const titleVal = String(fd.get("title") ?? "").trim();
    reviewMutation.mutate({
      bookingId: reviewBookingId,
      rating: Number(fd.get("rating") ?? 5),
      ...(titleVal ? { title: titleVal } : {}),
      comment: String(fd.get("comment") ?? "").trim(),
    });
  }

  async function handleCreateAndSendQuote(event: FormEvent<HTMLFormElement>, enquiry: EnquiryDto) {
    event.preventDefault();
    setActionNotice("");
    const fd = new FormData(event.currentTarget);
    const title = String(fd.get("title") ?? "").trim();
    const totalInr = Number(fd.get("totalInr") ?? 0);
    const advanceInr = Number(fd.get("advanceInr") ?? 0);
    const serviceRequirements = String(fd.get("serviceRequirements") ?? "").trim();

    if (title.length < 3 || serviceRequirements.length < 10 || totalInr <= 0 || advanceInr <= 0 || advanceInr > totalInr) {
      setActionNotice("Enter a valid quote title, requirements (10+ chars), total price, and advance amount.");
      return;
    }

    setSendingQuote(true);
    try {
      const draft = await workflowApi.createQuotation(enquiry.id, {
        ...(enquiry.serviceId ? { serviceId: enquiry.serviceId } : {}),
        title,
        serviceRequirements,
        eventStartAt: enquiry.eventStartAt,
        eventLocation: enquiry.eventLocation || enquiry.eventCity,
        eventCity: enquiry.eventCity,
        eventState: enquiry.eventState,
        items: [
          {
            title,
            quantity: 1,
            unitPriceMinor: Math.round(totalInr * 100),
          },
        ],
        requiredAdvanceMinor: Math.round(advanceInr * 100),
        cancellationPolicy: quotePolicy,
      });
      await workflowApi.sendQuotation(draft.id);
      setQuoteEnquiryId(null);
      setActionNotice("Quotation sent to client!");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
        queryClient.invalidateQueries({ queryKey: ["quotations"] }),
      ]);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Could not send quotation.");
    } finally {
      setSendingQuote(false);
    }
  }

  const enquiries = enquiriesQuery.data?.items ?? [];
  const quotations = quotationsQuery.data?.items ?? [];
  const bookings = bookingsQuery.data?.items ?? [];

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto min-h-[75vh] max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Workspace</p>
            <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Quotations & Bookings</h1>
          </div>
          <Button variant="outline" asChild><Link to="/dashboard">View dashboard</Link></Button>
        </div>

        {actionNotice && (
          <p role="status" className="mb-5 border border-border bg-muted px-4 py-3 text-sm text-foreground">
            {actionNotice}
          </p>
        )}

        {authLoading ? (
          <div className="h-[300px] animate-pulse border border-border bg-muted/40" />
        ) : !isAuthenticated ? (
          <div className="border border-border bg-card p-8 text-center">
            <CalendarCheck2 className="mx-auto size-8 text-primary" />
            <h2 className="mt-3 font-serif text-2xl">Sign in to manage bookings</h2>
            <Button className="mt-5" asChild><Link to="/login">Sign in</Link></Button>
          </div>
        ) : (
          <div className="space-y-10">
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-2xl">Booking Requests</h2>
                <Button variant="outline" size="sm" asChild><Link to="/explore">Find vendors</Link></Button>
              </div>
              {enquiries.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No booking requests yet.</p>
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {enquiries.map((enq) => {
                    const isMine = enq.consumerId === user?.id;
                    const active = ["OPEN", "IN_DISCUSSION"].includes(enq.status);
                    return (
                      <article key={enq.id} className="border border-border bg-card p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-primary">{enq.status}</p>
                            <h3 className="mt-1 font-serif text-xl">{enq.eventType}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {isMine ? enq.vendor?.businessName || "Vendor" : enq.consumer?.name || "Client"} · {new Date(enq.eventStartAt).toLocaleDateString("en-IN")} · {enq.eventCity}
                            </p>
                          </div>
                          {enq.budgetMinor ? (
                            <span className="shrink-0 text-sm font-semibold">{formatMinorInr(enq.budgetMinor)}</span>
                          ) : null}
                        </div>
                        <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{enq.requirements}</p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link to="/messages"><MessageCircle className="size-3.5" /> Messages</Link>
                          </Button>
                          {!isMine && active && (
                            <>
                              <Button size="sm" onClick={() => setQuoteEnquiryId(quoteEnquiryId === enq.id ? null : enq.id)}>
                                <Send className="size-3.5" /> Send quote
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => void runAction(() => workflowApi.declineEnquiry(enq.id), "Booking request declined.")}>
                                Decline
                              </Button>
                            </>
                          )}
                          {isMine && active && (
                            <Button size="sm" variant="ghost" onClick={() => void runAction(() => workflowApi.cancelEnquiry(enq.id), "Booking request cancelled.")}>
                              Cancel request
                            </Button>
                          )}
                        </div>
                        {quoteEnquiryId === enq.id && (
                          <form className="mt-4 space-y-3 border-t border-border pt-4" onSubmit={(e) => void handleCreateAndSendQuote(e, enq)}>
                            <div className="space-y-1">
                              <Label htmlFor={`q-title-${enq.id}`}>Quote title</Label>
                              <Input id={`q-title-${enq.id}`} name="title" defaultValue={`${enq.eventType} Package`} required />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                <Label htmlFor={`q-total-${enq.id}`}>Total amount (INR)</Label>
                                <Input id={`q-total-${enq.id}`} name="totalInr" type="number" min={500} required />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`q-adv-${enq.id}`}>Advance required (INR)</Label>
                                <Input id={`q-adv-${enq.id}`} name="advanceInr" type="number" min={100} required />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <Label>Cancellation policy</Label>
                              <Select value={quotePolicy} onValueChange={(v) => setQuotePolicy(v as "FLEXIBLE" | "MODERATE" | "STRICT")}>
                                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="FLEXIBLE">Flexible</SelectItem>
                                  <SelectItem value="MODERATE">Moderate</SelectItem>
                                  <SelectItem value="STRICT">Strict</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor={`q-req-${enq.id}`}>Service deliverables</Label>
                              <Textarea id={`q-req-${enq.id}`} name="serviceRequirements" rows={2} minLength={10} defaultValue={enq.requirements} required />
                            </div>
                            <div className="flex gap-2">
                              <Button type="submit" size="sm" disabled={sendingQuote}>
                                {sendingQuote ? "Sending..." : "Create & send quote"}
                              </Button>
                              <Button type="button" size="sm" variant="ghost" onClick={() => setQuoteEnquiryId(null)}>Cancel</Button>
                            </div>
                          </form>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <h2 className="font-serif text-2xl">Quotations</h2>
              {quotations.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No quotations yet.</p>
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {quotations.map((q) => (
                    <article key={q.id} className="border border-border bg-card p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-primary">{q.status}</p>
                          <h3 className="mt-1 font-serif text-xl">{q.title}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {q.vendor?.businessName || q.consumer?.name || "Quotation"}
                          </p>
                        </div>
                        <span className="font-semibold">{formatMinorInr(q.totalAmountMinor)}</span>
                      </div>
                      <p className="mt-3 text-xs text-muted-foreground">
                        Advance: {formatMinorInr(q.requiredAdvanceMinor)} · Policy: {q.cancellationPolicy}
                      </p>
                      {q.status === "DRAFT" && isVendor && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => void runAction(() => workflowApi.sendQuotation(q.id), "Quotation sent to client.")}>
                            <Send className="size-3.5" /> Send quote to client
                          </Button>
                        </div>
                      )}
                      {q.status === "SENT" && (!isVendor || q.consumer?.id === user?.id) && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => void runAction(() => workflowApi.acceptQuotation(q.id), "Quotation accepted and booking created.")}>
                            <Check className="size-3.5" /> Accept & book
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void runAction(() => workflowApi.rejectQuotation(q.id), "Quotation declined.")}>
                            <X className="size-3.5" /> Decline
                          </Button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="font-serif text-2xl">Bookings</h2>
              {bookings.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No bookings yet.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {bookings.map((b) => {
                    const isConsumer = b.consumerId === user?.id;
                    return (
                      <article key={b.id} className="border border-border bg-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                              {b.bookingReference} · {b.status} · {b.paymentStatus}
                            </p>
                            <h3 className="mt-1 font-serif text-xl">
                              {b.vendor?.businessName || b.consumer?.name || "Event booking"}
                            </h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Service date: {new Date(b.serviceStartAt).toLocaleDateString("en-IN")}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold">{formatMinorInr(b.totalAmountMinor)}</p>
                            <p className="text-xs text-muted-foreground">
                              Paid: {formatMinorInr(b.paidAmountMinor)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {!isConsumer && b.status === "PENDING_APPROVAL" && (
                            <>
                              <Button size="sm" onClick={() => void runAction(() => workflowApi.approveBooking(b.id), "Booking approved.")}>Approve</Button>
                              <Button size="sm" variant="outline" onClick={() => void runAction(() => workflowApi.rejectBooking(b.id), "Booking rejected.")}>Reject</Button>
                            </>
                          )}
                          {!isConsumer && b.status === "CONFIRMED" && (
                            <Button size="sm" onClick={() => void runAction(() => workflowApi.markDelivered(b.id), "Marked as delivered.")}>Mark delivered</Button>
                          )}
                          {isConsumer && b.status === "IN_PROGRESS" && (
                            <Button size="sm" onClick={() => void runAction(() => workflowApi.confirmCompletion(b.id), "Booking completed.")}>Confirm completion</Button>
                          )}
                          {["PENDING_APPROVAL", "AWAITING_PAYMENT", "CONFIRMED"].includes(b.status) && (
                            <Button size="sm" variant="ghost" onClick={() => void runAction(() => workflowApi.cancelBooking(b.id), "Booking cancelled.")}>Cancel</Button>
                          )}
                          {isConsumer && b.status === "COMPLETED" && (
                            <Button size="sm" variant="outline" onClick={() => setReviewBookingId(b.id)}>
                              <Star className="size-3.5" /> Write review
                            </Button>
                          )}
                        </div>

                        <BookingPaymentPanel
                          booking={b}
                          isConsumer={isConsumer}
                          user={user}
                          onStatusMessage={setActionNotice}
                        />

                        {reviewBookingId === b.id && (
                          <form className="mt-4 space-y-3 border-t border-border pt-4" onSubmit={submitReview}>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                <Label htmlFor="rev-rating">Rating (1–5)</Label>
                                <Input id="rev-rating" name="rating" type="number" min={1} max={5} defaultValue={5} required />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor="rev-title">Title (optional)</Label>
                                <Input id="rev-title" name="title" placeholder="Wonderful experience" />
                              </div>
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor="rev-comment">Review</Label>
                              <Textarea id="rev-comment" name="comment" rows={3} minLength={5} required />
                            </div>
                            <div className="flex gap-2">
                              <Button type="submit" size="sm" disabled={reviewMutation.isPending}>Submit review</Button>
                              <Button type="button" size="sm" variant="ghost" onClick={() => setReviewBookingId(null)}>Cancel</Button>
                            </div>
                          </form>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
