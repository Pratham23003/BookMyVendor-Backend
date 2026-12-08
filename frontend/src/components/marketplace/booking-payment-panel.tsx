import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, CreditCard, ReceiptIndianRupee, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { openRazorpayCheckout } from "@/lib/razorpay-checkout";
import { formatMinorInr, workflowApi, type BookingDto, type PaymentOrderDto } from "@/lib/workflow-api";

type Props = {
  booking: BookingDto;
  isConsumer: boolean;
  user?: { name?: string | undefined; email?: string | undefined } | null;
  onStatusMessage?: ((msg: string) => void) | undefined;
};

export function BookingPaymentPanel({ booking, isConsumer, user, onStatusMessage }: Props) {
  const queryClient = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [customInr, setCustomInr] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeOrder, setActiveOrder] = useState<PaymentOrderDto | null>(null);
  const [localMessage, setLocalMessage] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (booking.status !== "AWAITING_PAYMENT" && !showHistory) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [booking.status, showHistory]);

  const isClosedBooking = ["CANCELLED", "REJECTED", "EXPIRED"].includes(booking.status);
  const remainingMinor = isClosedBooking ? 0 : Math.max(0, booking.totalAmountMinor - booking.paidAmountMinor);
  const remainingInr = Math.round(remainingMinor / 100);
  const canPayAdvance = isConsumer && !isClosedBooking && booking.status === "AWAITING_PAYMENT";
  const canPayBalance =
    isConsumer &&
    !isClosedBooking &&
    (booking.status === "CONFIRMED" || booking.status === "IN_PROGRESS" || booking.status === "COMPLETED") &&
    remainingMinor > 0;
  const canCheckRefund =
    isConsumer && booking.paidAmountMinor > 0 && (booking.status === "CANCELLED" || booking.status === "EXPIRED");

  const paymentsQuery = useQuery({
    queryKey: ["booking-payments", booking.id],
    queryFn: () => workflowApi.listBookingPayments(booking.id),
    enabled: showHistory,
    retry: false,
  });

  const refundsQuery = useQuery({
    queryKey: ["booking-refunds", booking.id],
    queryFn: () => workflowApi.listBookingRefunds(booking.id),
    enabled: showHistory || canCheckRefund,
    retry: false,
  });

  function report(msg: string, isError = false) {
    setLocalMessage(msg);
    onStatusMessage?.(msg);
    if (isError) toast.error(msg, { duration: 4000 });
    else toast.success(msg, { duration: 4000 });
  }

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["bookings"] }),
      queryClient.invalidateQueries({ queryKey: ["booking-payments", booking.id] }),
      queryClient.invalidateQueries({ queryKey: ["booking-refunds", booking.id] }),
      queryClient.invalidateQueries({ queryKey: ["dashboards"] }),
    ]);
  }

  async function launchOrderCheckout(order: PaymentOrderDto, label: string) {
    setActiveOrder(order);
    if (order.provider === "razorpay" && order.metadata?.keyId && order.metadata?.orderId) {
      const result = await openRazorpayCheckout({
        keyId: order.metadata.keyId,
        orderId: order.metadata.orderId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        bookingReference: booking.bookingReference,
        ...(user
          ? {
              prefill: {
                ...(user.name ? { name: user.name } : {}),
                ...(user.email ? { email: user.email } : {}),
              },
            }
          : {}),
      });
      await workflowApi.verifyRazorpayPayment(result);
      setActiveOrder(null);
      setCustomMode(false);
      setCustomInr("");
      report(`${label} verified successfully!`);
      await refreshAll();
      return;
    }

    setShowHistory(true);
    report(`${label} order created (${order.providerOrderId ?? order.id}). Awaiting payment gateway confirmation.`);
    await refreshAll();
  }

  async function handlePayAdvance() {
    setBusy(true);
    setLocalMessage("");
    try {
      const order = await workflowApi.initiateAdvancePayment(booking.id);
      await launchOrderCheckout(order, "Advance payment");
    } catch (err) {
      report(err instanceof Error ? err.message : "Could not initiate advance payment.", true);
    } finally {
      setBusy(false);
    }
  }

  async function handlePayBalance(customAmountMinor?: number) {
    if (customAmountMinor !== undefined && (customAmountMinor <= 0 || customAmountMinor > remainingMinor)) {
      report(`Enter an amount between ₹1 and ${formatMinorInr(remainingMinor)}.`, true);
      return;
    }
    setBusy(true);
    setLocalMessage("");
    try {
      const order = await workflowApi.initiateBalancePayment(booking.id, customAmountMinor);
      await launchOrderCheckout(order, "Balance payment");
    } catch (err) {
      report(err instanceof Error ? err.message : "Could not initiate balance payment.", true);
    } finally {
      setBusy(false);
    }
  }

  async function handleInitiateRefund() {
    setBusy(true);
    setLocalMessage("");
    try {
      await workflowApi.initiateBookingRefunds(booking.id, "Booking cancelled refund request");
      report("Refund initiated and submitted.");
      await refreshAll();
    } catch (err) {
      report(err instanceof Error ? err.message : "Refund could not be initiated.", true);
    } finally {
      setBusy(false);
    }
  }

  const payments = paymentsQuery.data ?? [];
  const refunds = refundsQuery.data ?? [];

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="grid grid-cols-2 gap-3 bg-secondary/35 p-3 text-xs sm:grid-cols-4">
        <div>
          <span className="text-muted-foreground">{isClosedBooking ? "Booking total" : "Total"}</span>
          <p className="mt-0.5 font-semibold text-foreground">{formatMinorInr(booking.totalAmountMinor)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">{isClosedBooking ? "Status" : "Advance required"}</span>
          <p className={`mt-0.5 font-semibold ${isClosedBooking ? "text-destructive" : "text-foreground"}`}>
            {isClosedBooking ? booking.status : formatMinorInr(booking.requiredAdvanceMinor)}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground">Paid</span>
          <p className="mt-0.5 font-semibold text-olive">{formatMinorInr(booking.paidAmountMinor)}</p>
        </div>
        <div>
          <span className="text-muted-foreground">{isClosedBooking ? "Due" : "Remaining"}</span>
          <p className="mt-0.5 font-semibold text-foreground">
            {isClosedBooking ? "₹0 (Closed)" : formatMinorInr(remainingMinor)}
          </p>
        </div>
      </div>

      {isClosedBooking && booking.paidAmountMinor === 0 && (
        <p className="mt-3 border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          Booking {booking.status.toLowerCase()} — no further payment is required or accepted.
        </p>
      )}

      {localMessage && (
        <p role="status" className="mt-3 border border-border bg-muted px-3 py-2 text-xs text-foreground">
          {localMessage}
        </p>
      )}

      {canPayAdvance && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-primary/25 bg-primary/5 p-3">
          <div className="flex items-center gap-2 text-xs text-foreground">
            <ShieldCheck className="size-4 shrink-0 text-primary" />
            <span>
              Pay the required advance to confirm this booking.{" "}
              {booking.paymentDueAt && (() => {
                const diffMs = new Date(booking.paymentDueAt).getTime() - nowMs;
                if (diffMs <= 0) return <strong className="text-destructive">Payment deadline expired.</strong>;
                const totalMins = Math.floor(diffMs / 60000);
                const hrs = Math.floor(totalMins / 60);
                const mins = totalMins % 60;
                const secs = Math.floor((diffMs % 60000) / 1000);
                const label = hrs > 0 ? `${hrs}h ${mins}m` : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
                return <strong className="text-primary">Time left: {label}.</strong>;
              })()}{" "}
              Free cancellation (&gt; 3 days before event): 100% refund; within 3 days: partial refund.
            </span>
          </div>
          <Button size="sm" disabled={busy} onClick={() => void handlePayAdvance()}>
            <CreditCard className="size-3.5" />
            {busy ? "Opening checkout..." : `Pay advance (${formatMinorInr(booking.requiredAdvanceMinor)})`}
          </Button>
        </div>
      )}

      {canPayBalance && (
        <div className="mt-3 space-y-2.5 border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              Remaining balance due: {formatMinorInr(remainingMinor)}
            </span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => void handlePayBalance()}>
                <CreditCard className="size-3.5" />
                {busy ? "Processing..." : `Pay full balance (${formatMinorInr(remainingMinor)})`}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setCustomMode((prev) => !prev)}
              >
                {customMode ? "Hide custom" : "Custom amount"}
              </Button>
            </div>
          </div>

          {customMode && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
              <Input
                type="number"
                min={1}
                max={remainingInr}
                step={100}
                value={customInr}
                onChange={(e) => setCustomInr(e.target.value)}
                placeholder={`Amount up to ₹${remainingInr}`}
                aria-label="Custom payment amount in INR"
                className="h-9 w-48"
              />
              <Button
                type="button"
                size="sm"
                disabled={busy || !customInr}
                onClick={() => {
                  const amountMinor = Math.round(Number(customInr) * 100);
                  void handlePayBalance(Number.isFinite(amountMinor) ? amountMinor : 0);
                }}
              >
                Pay ₹{customInr || "0"}
              </Button>
            </div>
          )}
        </div>
      )}

      {activeOrder && activeOrder.provider !== "razorpay" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-border bg-secondary/40 p-3 text-xs">
          <div>
            <p className="font-medium text-foreground">Order created ({activeOrder.provider})</p>
            <p className="text-muted-foreground">
              Order ID: {activeOrder.providerOrderId ?? activeOrder.id} · {formatMinorInr(activeOrder.amountMinor)} · {activeOrder.status}
            </p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void refreshAll()}>
            <RefreshCw className="size-3.5" /> Refresh status
          </Button>
        </div>
      )}

      {canCheckRefund && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-border bg-secondary/35 p-3 text-xs">
          <span>
            {refunds.length > 0
              ? `Refunds recorded: ${refunds.map((r) => `${formatMinorInr(r.amountMinor)} (${r.status})`).join(", ")}`
              : "Booking cancelled after payment. Check refund eligibility."}
          </span>
          {refunds.length === 0 && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void handleInitiateRefund()}>
              <RotateCcw className="size-3.5" /> Request refund
            </Button>
          )}
        </div>
      )}

      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ReceiptIndianRupee className="size-3.5 text-primary" />
          {showHistory ? "Hide payment history" : "Payment history & receipts"}
          {showHistory ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </button>

        {showHistory && (
          <div className="mt-2.5 space-y-2 border border-border bg-background/70 p-3 text-xs">
            {paymentsQuery.isLoading ? (
              <p className="text-muted-foreground">Loading transactions…</p>
            ) : payments.length === 0 ? (
              <p className="text-muted-foreground">No payment transactions recorded yet.</p>
            ) : (
              payments.map((tx) => (
                <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 last:border-b-0 last:pb-0">
                  <div>
                    <p className="font-medium text-foreground">
                      {tx.purpose || "PAYMENT"} · {formatMinorInr(tx.amountMinor)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {tx.provider} · Order: {tx.providerOrderId ?? tx.id}
                      {tx.createdAt ? ` · ${new Date(tx.createdAt).toLocaleString("en-IN")}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-sm bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                      {tx.status}
                    </span>
                    {isConsumer &&
                      !isClosedBooking &&
                      tx.status === "PENDING" &&
                      tx.provider === "razorpay" &&
                      tx.metadata?.keyId &&
                      tx.metadata?.orderId && (() => {
                        const createdMs = tx.createdAt ? new Date(tx.createdAt).getTime() : nowMs;
                        const retryLeftMs = createdMs + 10 * 60 * 1000 - nowMs;
                        if (retryLeftMs <= 0) {
                          return (
                            <span className="rounded-sm bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">
                              Payment failed
                            </span>
                          );
                        }
                        const mins = Math.floor(retryLeftMs / 60000);
                        const secs = Math.floor((retryLeftMs % 60000) / 1000);
                        const countdown = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
                        return (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                              setBusy(true);
                              void launchOrderCheckout(tx, "Retry payment").finally(() => setBusy(false));
                            }}
                          >
                            Retry payment ({countdown})
                          </Button>
                        );
                      })()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
