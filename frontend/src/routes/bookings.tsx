import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck2, Check, CreditCard, Star, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { openRazorpayCheckout } from "@/lib/razorpay-checkout";
import { formatMinorInr, workflowApi, type BookingDto } from "@/lib/workflow-api";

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

  const quotationsQuery = useQuery({
    queryKey: ["quotations"],
    queryFn: () => workflowApi.listQuotations(),
    enabled: isAuthenticated,
    retry: false,
  });

  const isVendor = Boolean(user?.roles?.includes("VENDOR"));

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
      await queryClient.invalidateQueries({ queryKey: ["quotations"] });
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function handlePay(booking: BookingDto, kind: "advance" | "balance") {
    setActionNotice("");
    try {
      const order =
        kind === "advance"
          ? await workflowApi.initiateAdvancePayment(booking.id)
          : await workflowApi.initiateBalancePayment(booking.id);

      if (order.provider === "razorpay" && order.metadata?.keyId && order.metadata?.orderId) {
        const result = await openRazorpayCheckout({
          keyId: order.metadata.keyId,
          orderId: order.metadata.orderId,
          amountMinor: order.amountMinor,
          currency: order.currency,
          bookingReference: booking.bookingReference,
          ...(user ? { prefill: { name: user.name, email: user.email } } : {}),
        });
        await workflowApi.verifyRazorpayPayment(result);
        setActionNotice("Payment verified via Razorpay!");
      } else {
        setActionNotice(
          kind === "advance"
            ? "Advance payment order created."
            : "Balance payment order created."
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Payment failed.");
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
                      {q.status === "SENT" && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => void runAction(() => workflowApi.acceptQuotation(q.id), "Quotation accepted and booking created.")}>
                            <Check className="size-3.5" /> Accept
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
                          {isConsumer && b.status === "AWAITING_PAYMENT" && (
                            <Button size="sm" onClick={() => void handlePay(b, "advance")}>
                              <CreditCard className="size-3.5" /> Pay advance ({formatMinorInr(b.requiredAdvanceMinor)})
                            </Button>
                          )}
                          {isConsumer && (b.status === "CONFIRMED" || b.status === "IN_PROGRESS") && b.paidAmountMinor < b.totalAmountMinor && (
                            <Button size="sm" variant="outline" onClick={() => void handlePay(b, "balance")}>
                              <CreditCard className="size-3.5" /> Pay remaining balance
                            </Button>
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
