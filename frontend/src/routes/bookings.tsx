import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck2, Check, ChevronDown, ChevronUp, CreditCard, MessageCircle, RotateCcw, Search, Send, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BookingPaymentPanel } from "@/components/marketplace/booking-payment-panel";
import { SiteFooter, SiteHeader, TablePagination } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { formatMinorInr, workflowApi, type BookingDto, type EnquiryDto, type ReviewDto } from "@/lib/workflow-api";

const REMOVABLE_STATUSES = new Set([
  "DECLINED",
  "CANCELLED",
  "REJECTED",
  "EXPIRED",
  "WITHDRAWN",
  "SUPERSEDED",
]);

type HiddenItems = {
  enquiries: string[];
  quotations: string[];
  bookings: string[];
};

const EMPTY_HIDDEN: HiddenItems = { enquiries: [], quotations: [], bookings: [] };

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
  const [selectedRating, setSelectedRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const [quoteEnquiryId, setQuoteEnquiryId] = useState<string | null>(null);
  const [quotePolicy, setQuotePolicy] = useState<"FLEXIBLE" | "MODERATE" | "STRICT">("MODERATE");
  const [quoteTotalInput, setQuoteTotalInput] = useState("");
  const [quoteAdvanceInput, setQuoteAdvanceInput] = useState("");
  const [quoteFormError, setQuoteFormError] = useState("");
  const [sendingQuote, setSendingQuote] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState<"ALL" | "ENQUIRIES" | "QUOTATIONS" | "BOOKINGS">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ACTION_REQUIRED" | "ACCEPTED_CONFIRMED" | "CLOSED">("ALL");
  const [enquiriesPage, setEnquiriesPage] = useState(1);
  const [enquiriesLimit, setEnquiriesLimit] = useState(10);
  const [quotationsPage, setQuotationsPage] = useState(1);
  const [quotationsLimit, setQuotationsLimit] = useState(10);
  const [bookingsPage, setBookingsPage] = useState(1);
  const [bookingsLimit, setBookingsLimit] = useState(10);
  const [hidden, setHidden] = useState<HiddenItems>(EMPTY_HIDDEN);
  const [purged, setPurged] = useState<HiddenItems>(EMPTY_HIDDEN);

  const hiddenKey = user?.id ? `bmv_hidden_booking_items_${user.id}` : null;
  const purgedKey = user?.id ? `bmv_purged_booking_items_${user.id}` : null;

  function loadBuckets(key: string | null): HiddenItems {
    if (!key || typeof window === "undefined") return EMPTY_HIDDEN;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return EMPTY_HIDDEN;
      const parsed = JSON.parse(raw) as Partial<HiddenItems>;
      return {
        enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
        quotations: Array.isArray(parsed.quotations) ? parsed.quotations : [],
        bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      };
    } catch {
      return EMPTY_HIDDEN;
    }
  }

  function saveBuckets(key: string | null, next: HiddenItems) {
    if (!key || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Ignore storage errors */
    }
  }

  useEffect(() => {
    setHidden(loadBuckets(hiddenKey));
    setPurged(loadBuckets(purgedKey));
  }, [hiddenKey, purgedKey]);

  function hideRecord(kind: keyof HiddenItems, id: string) {
    setHidden((prev) => {
      const next: HiddenItems = {
        ...prev,
        [kind]: prev[kind].includes(id) ? prev[kind] : [...prev[kind], id],
      };
      saveBuckets(hiddenKey, next);
      return next;
    });
    toast.success("Moved to Trash Bin.", { duration: 3000 });
  }

  function restoreItem(kind: keyof HiddenItems, id: string) {
    setHidden((prev) => {
      const next: HiddenItems = {
        ...prev,
        [kind]: prev[kind].filter((entry) => entry !== id),
      };
      saveBuckets(hiddenKey, next);
      return next;
    });
    toast.success("Restored item.", { duration: 3000 });
  }

  function permanentDeleteItem(kind: keyof HiddenItems, id: string) {
    setHidden((prev) => {
      const next: HiddenItems = {
        ...prev,
        [kind]: prev[kind].filter((entry) => entry !== id),
      };
      saveBuckets(hiddenKey, next);
      return next;
    });
    setPurged((prev) => {
      const next: HiddenItems = {
        ...prev,
        [kind]: prev[kind].includes(id) ? prev[kind] : [...prev[kind], id],
      };
      saveBuckets(purgedKey, next);
      return next;
    });
    toast.success("Permanently deleted.", { duration: 3000 });
  }

  function restoreHidden() {
    setHidden(EMPTY_HIDDEN);
    saveBuckets(hiddenKey, EMPTY_HIDDEN);
    toast.success("Restored all items from Trash Bin.", { duration: 3000 });
  }

  function emptyTrash() {
    const nextPurged: HiddenItems = {
      enquiries: Array.from(new Set([...purged.enquiries, ...hidden.enquiries])),
      quotations: Array.from(new Set([...purged.quotations, ...hidden.quotations])),
      bookings: Array.from(new Set([...purged.bookings, ...hidden.bookings])),
    };
    setPurged(nextPurged);
    saveBuckets(purgedKey, nextPurged);
    setHidden(EMPTY_HIDDEN);
    saveBuckets(hiddenKey, EMPTY_HIDDEN);
    toast.success("Trash Bin emptied permanently.", { duration: 3000 });
  }

  const isVendor = Boolean(user?.roles?.some((r) => String(r).toUpperCase() === "VENDOR"));

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const hasActiveFilter = normalizedSearch.length > 0 || sectionFilter !== "ALL" || statusFilter !== "ALL";

  useEffect(() => {
    setEnquiriesPage(1);
    setQuotationsPage(1);
    setBookingsPage(1);
  }, [normalizedSearch, sectionFilter, statusFilter]);

  const enquiriesQuery = useQuery({
    queryKey: ["enquiries", isVendor, enquiriesPage, enquiriesLimit],
    queryFn: async () => {
      const consumerRes = await workflowApi.listConsumerEnquiries({
        page: enquiriesPage,
        limit: enquiriesLimit,
      });
      if (!isVendor) {
        return {
          items: consumerRes.items,
          pagination: consumerRes.pagination ?? {
            page: enquiriesPage,
            limit: enquiriesLimit,
            totalItems: consumerRes.items.length,
            totalPages: Math.max(1, Math.ceil(consumerRes.items.length / enquiriesLimit)),
            hasNextPage: false,
            hasPrevPage: enquiriesPage > 1,
          },
        };
      }
      try {
        const vendorRes = await workflowApi.listVendorEnquiries({
          page: enquiriesPage,
          limit: enquiriesLimit,
        });
        const byId = new Map<string, EnquiryDto>();
        for (const item of [...consumerRes.items, ...vendorRes.items]) {
          byId.set(item.id, item);
        }
        const totalItems =
          (consumerRes.pagination?.totalItems ?? consumerRes.items.length) +
          (vendorRes.pagination?.totalItems ?? vendorRes.items.length);
        const totalPages = Math.max(
          1,
          consumerRes.pagination?.totalPages ?? 1,
          vendorRes.pagination?.totalPages ?? 1,
        );
        return {
          items: Array.from(byId.values()),
          pagination: {
            page: enquiriesPage,
            limit: enquiriesLimit,
            totalItems,
            totalPages,
            hasNextPage: Boolean(consumerRes.pagination?.hasNextPage || vendorRes.pagination?.hasNextPage),
            hasPrevPage: enquiriesPage > 1,
          },
        };
      } catch {
        return {
          items: consumerRes.items,
          pagination: consumerRes.pagination ?? {
            page: enquiriesPage,
            limit: enquiriesLimit,
            totalItems: consumerRes.items.length,
            totalPages: Math.max(1, Math.ceil(consumerRes.items.length / enquiriesLimit)),
            hasNextPage: false,
            hasPrevPage: enquiriesPage > 1,
          },
        };
      }
    },
    enabled: isAuthenticated,
    placeholderData: (prev) => prev,
    refetchInterval: 5_000,
    retry: false,
  });

  const quotationsQuery = useQuery({
    queryKey: ["quotations", quotationsPage, quotationsLimit],
    queryFn: () => workflowApi.listQuotations({ page: quotationsPage, limit: quotationsLimit }),
    enabled: isAuthenticated,
    placeholderData: (prev) => prev,
    refetchInterval: 5_000,
    retry: false,
  });

  const acceptedQuotesQuery = useQuery({
    queryKey: ["quotations", "status-accepted"],
    queryFn: () => workflowApi.listQuotations({ status: "ACCEPTED", limit: 50 }),
    enabled: isAuthenticated,
    refetchInterval: 5_000,
    retry: false,
  });

  const sentQuotesQuery = useQuery({
    queryKey: ["quotations", "status-sent"],
    queryFn: () => workflowApi.listQuotations({ status: "SENT", limit: 50 }),
    enabled: isAuthenticated,
    refetchInterval: 5_000,
    retry: false,
  });

  const bookingsQuery = useQuery({
    queryKey: ["bookings", isVendor, bookingsPage, bookingsLimit],
    queryFn: async () => {
      const consumerRes = await workflowApi.listBookings({
        page: bookingsPage,
        limit: bookingsLimit,
      });
      if (!isVendor) {
        return {
          items: consumerRes.items,
          pagination: consumerRes.pagination ?? {
            page: bookingsPage,
            limit: bookingsLimit,
            totalItems: consumerRes.items.length,
            totalPages: Math.max(1, Math.ceil(consumerRes.items.length / bookingsLimit)),
            hasNextPage: false,
            hasPrevPage: bookingsPage > 1,
          },
        };
      }
      try {
        const vendorRes = await workflowApi.listVendorBookings({
          page: bookingsPage,
          limit: bookingsLimit,
        });
        const byId = new Map<string, BookingDto>();
        for (const item of [...consumerRes.items, ...vendorRes.items]) {
          byId.set(item.id, item);
        }
        const totalItems =
          (consumerRes.pagination?.totalItems ?? consumerRes.items.length) +
          (vendorRes.pagination?.totalItems ?? vendorRes.items.length);
        const totalPages = Math.max(
          1,
          consumerRes.pagination?.totalPages ?? 1,
          vendorRes.pagination?.totalPages ?? 1,
        );
        return {
          items: Array.from(byId.values()),
          pagination: {
            page: bookingsPage,
            limit: bookingsLimit,
            totalItems,
            totalPages,
            hasNextPage: Boolean(consumerRes.pagination?.hasNextPage || vendorRes.pagination?.hasNextPage),
            hasPrevPage: bookingsPage > 1,
          },
        };
      } catch {
        return {
          items: consumerRes.items,
          pagination: consumerRes.pagination ?? {
            page: bookingsPage,
            limit: bookingsLimit,
            totalItems: consumerRes.items.length,
            totalPages: Math.max(1, Math.ceil(consumerRes.items.length / bookingsLimit)),
            hasNextPage: false,
            hasPrevPage: bookingsPage > 1,
          },
        };
      }
    },
    enabled: isAuthenticated,
    placeholderData: (prev) => prev,
    refetchInterval: 5_000,
    retry: false,
  });

  const myReviewsQuery = useQuery({
    queryKey: ["reviews", "me"],
    queryFn: () => workflowApi.listMyConsumerReviews({ limit: 50 }),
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
      setSelectedRating(0);
      setHoverRating(0);
      setActionNotice("Thank you! Your rating and review have been submitted.");
      toast.success("Rating and review submitted!", { duration: 3500 });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["reviews", "me"] }),
        queryClient.invalidateQueries({ queryKey: ["vendors"] }),
        queryClient.invalidateQueries({ queryKey: ["vendor-reviews"] }),
      ]);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Could not submit review.";
      setActionNotice(msg);
      toast.error(msg, { duration: 4000 });
    },
  });

  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewBookingId) return;
    if (selectedRating < 1 || selectedRating > 5) {
      toast.error("Please select a star rating from 1 to 5.");
      return;
    }
    const fd = new FormData(event.currentTarget);
    const titleVal = String(fd.get("title") ?? "").trim();
    reviewMutation.mutate({
      bookingId: reviewBookingId,
      rating: selectedRating,
      ...(titleVal ? { title: titleVal } : {}),
      comment: String(fd.get("comment") ?? "").trim(),
    });
  }

  async function handleCreateAndSendQuote(event: FormEvent<HTMLFormElement>, enquiry: EnquiryDto) {
    event.preventDefault();
    setActionNotice("");
    setQuoteFormError("");
    const fd = new FormData(event.currentTarget);
    const title = String(fd.get("title") ?? "").trim();
    const totalInr = Number(fd.get("totalInr") ?? 0);
    const advanceInr = Number(fd.get("advanceInr") ?? 0);
    const serviceRequirements = String(fd.get("serviceRequirements") ?? "").trim();

    if (title.length < 3) {
      const msg = "Quote title must be at least 3 characters.";
      setQuoteFormError(msg);
      setActionNotice(msg);
      toast.error(msg);
      return;
    }
    if (serviceRequirements.length < 10) {
      const msg = "Service deliverables must be at least 10 characters.";
      setQuoteFormError(msg);
      setActionNotice(msg);
      toast.error(msg);
      return;
    }
    if (!Number.isFinite(totalInr) || totalInr <= 0 || !Number.isFinite(advanceInr) || advanceInr <= 0) {
      const msg = "Enter a valid total amount and advance amount.";
      setQuoteFormError(msg);
      setActionNotice(msg);
      toast.error(msg);
      return;
    }
    if (advanceInr > totalInr) {
      const msg = "Advance payment cannot be greater than total amount.";
      setQuoteFormError(msg);
      setActionNotice(msg);
      toast.error(msg);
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
      setQuoteTotalInput("");
      setQuoteAdvanceInput("");
      setQuoteFormError("");
      setActionNotice("Quotation sent to client!");
      toast.success("Quotation sent to client!");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["enquiries"] }),
        queryClient.invalidateQueries({ queryKey: ["quotations"] }),
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not send quotation.";
      setQuoteFormError(msg);
      setActionNotice(msg);
      toast.error(msg);
    } finally {
      setSendingQuote(false);
    }
  }

  const allEnquiries = (enquiriesQuery.data?.items ?? []).filter((e) => !purged.enquiries.includes(e.id));
  const allQuotations = (quotationsQuery.data?.items ?? []).filter((q) => !purged.quotations.includes(q.id));
  const allBookings = (bookingsQuery.data?.items ?? []).filter((b) => !purged.bookings.includes(b.id));

  const enquiries = allEnquiries.filter((e) => !hidden.enquiries.includes(e.id));
  const quotations = allQuotations.filter((q) => !hidden.quotations.includes(q.id));
  const bookings = allBookings.filter((b) => !hidden.bookings.includes(b.id));
  const closedEnquiryIds = new Set(
    (enquiriesQuery.data?.items ?? [])
      .filter((e) => ["CANCELLED", "DECLINED", "CLOSED"].includes(e.status))
      .map((e) => e.id),
  );
  const acceptedEnquiryIds = new Set(
    [
      ...(acceptedQuotesQuery.data?.items ?? []),
      ...(quotationsQuery.data?.items ?? []).filter((q) => q.status === "ACCEPTED"),
    ].map((q) => q.enquiryId),
  );
  const sentEnquiryIds = new Set(
    [
      ...(sentQuotesQuery.data?.items ?? []),
      ...(quotationsQuery.data?.items ?? []).filter((q) => q.status === "SENT"),
    ].map((q) => q.enquiryId),
  );

  const reviewByBookingId = new Map<string, ReviewDto>(
    (myReviewsQuery.data?.items ?? []).map((rev) => [rev.bookingId, rev]),
  );

  const enquiriesPagination = enquiriesQuery.data?.pagination ?? {
    page: enquiriesPage,
    limit: enquiriesLimit,
    totalItems: allEnquiries.length,
    totalPages: Math.max(1, Math.ceil(allEnquiries.length / enquiriesLimit)),
    hasNextPage: false,
    hasPrevPage: enquiriesPage > 1,
  };
  const quotationsPagination = quotationsQuery.data?.pagination ?? {
    page: quotationsPage,
    limit: quotationsLimit,
    totalItems: allQuotations.length,
    totalPages: Math.max(1, Math.ceil(allQuotations.length / quotationsLimit)),
    hasNextPage: false,
    hasPrevPage: quotationsPage > 1,
  };
  const bookingsPagination = bookingsQuery.data?.pagination ?? {
    page: bookingsPage,
    limit: bookingsLimit,
    totalItems: allBookings.length,
    totalPages: Math.max(1, Math.ceil(allBookings.length / bookingsLimit)),
    hasNextPage: false,
    hasPrevPage: bookingsPage > 1,
  };

  function matchesStatusBucket(status: string, extra?: { hasAcceptedQuote?: boolean; isMine?: boolean; isConsumer?: boolean }) {
    if (statusFilter === "ALL") return true;
    const isClosed = REMOVABLE_STATUSES.has(status) || status === "CLOSED";
    if (statusFilter === "CLOSED") return isClosed;
    if (statusFilter === "ACCEPTED_CONFIRMED") {
      return Boolean(extra?.hasAcceptedQuote) || ["ACCEPTED", "CONFIRMED", "COMPLETED"].includes(status);
    }
    if (statusFilter === "ACTION_REQUIRED") {
      if (extra?.hasAcceptedQuote) return false;
      if (["DRAFT", "PENDING_APPROVAL", "IN_PROGRESS"].includes(status)) return true;
      if (status === "SENT" && (!isVendor || extra?.isConsumer)) return true;
      if (status === "AWAITING_PAYMENT" && extra?.isConsumer) return true;
      if (["OPEN", "IN_DISCUSSION"].includes(status) && !extra?.isMine) return true;
      return false;
    }
    // ACTIVE
    return !isClosed && status !== "COMPLETED";
  }

  const filteredEnquiries = enquiries.filter((enq) => {
    const isMine = enq.consumerId === user?.id;
    const hasAcceptedQuote = acceptedEnquiryIds.has(enq.id);
    if (!matchesStatusBucket(enq.status, { hasAcceptedQuote, isMine })) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      enq.eventType,
      enq.eventCity,
      enq.requirements,
      enq.status,
      enq.vendor?.businessName,
      enq.consumer?.name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const filteredQuotations = quotations.filter((q) => {
    const isConsumer = q.consumer?.id === user?.id;
    if (!matchesStatusBucket(q.status, { isConsumer })) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      q.title,
      q.status,
      q.cancellationPolicy,
      q.vendor?.businessName,
      q.consumer?.name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const filteredBookings = bookings.filter((b) => {
    const isConsumer = b.consumerId === user?.id;
    if (!matchesStatusBucket(b.status, { isConsumer })) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      b.bookingReference,
      b.status,
      b.paymentStatus,
      b.vendor?.businessName,
      b.consumer?.name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const trashedEnquiries = allEnquiries.filter((e) => hidden.enquiries.includes(e.id));
  const trashedQuotations = allQuotations.filter((q) => hidden.quotations.includes(q.id));
  const trashedBookings = allBookings.filter((b) => hidden.bookings.includes(b.id));
  const hiddenCount = trashedEnquiries.length + trashedQuotations.length + trashedBookings.length;

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto min-h-[75vh] max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Workspace</p>
            <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Quotations & Bookings</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={showTrash ? "default" : "outline"}
              size="sm"
              onClick={() => setShowTrash((prev) => !prev)}
            >
              <Trash2 className="size-3.5" /> Trash Bin ({hiddenCount})
            </Button>
            <Button variant="outline" asChild><Link to="/dashboard">View dashboard</Link></Button>
          </div>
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
            {showTrash && (
              <section className="border border-border bg-card p-5 shadow-marketplace sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Trash Bin</p>
                    <h2 className="mt-1 font-serif text-2xl">Deleted declined & cancelled events</h2>
                  </div>
                  {hiddenCount > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={restoreHidden}>
                        <RotateCcw className="size-3.5" /> Restore all
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={emptyTrash}
                      >
                        <Trash2 className="size-3.5" /> Empty trash
                      </Button>
                    </div>
                  )}
                </div>

                {hiddenCount === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">Trash Bin is empty.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {trashedEnquiries.map((enq) => (
                      <div key={`trash-enq-${enq.id}`} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background/70 p-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Booking Request · {enq.status}
                          </p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {enq.eventType} — {enq.consumerId === user?.id ? enq.vendor?.businessName || "Vendor" : enq.consumer?.name || "Client"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(enq.eventStartAt).toLocaleDateString("en-IN")} · {enq.eventCity}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => restoreItem("enquiries", enq.id)}>
                            <RotateCcw className="size-3.5" /> Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => permanentDeleteItem("enquiries", enq.id)}
                          >
                            <Trash2 className="size-3.5" /> Permanent delete
                          </Button>
                        </div>
                      </div>
                    ))}
                    {trashedQuotations.map((q) => (
                      <div key={`trash-quote-${q.id}`} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background/70 p-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Quotation · {q.status}
                          </p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {q.title} — {q.vendor?.businessName || q.consumer?.name || "Quotation"}
                          </p>
                          <p className="text-xs text-muted-foreground">{formatMinorInr(q.totalAmountMinor)}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => restoreItem("quotations", q.id)}>
                            <RotateCcw className="size-3.5" /> Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => permanentDeleteItem("quotations", q.id)}
                          >
                            <Trash2 className="size-3.5" /> Permanent delete
                          </Button>
                        </div>
                      </div>
                    ))}
                    {trashedBookings.map((b) => (
                      <div key={`trash-book-${b.id}`} className="flex flex-wrap items-center justify-between gap-3 border border-border bg-background/70 p-4">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Booking · {b.bookingReference} · {b.status}
                          </p>
                          <p className="mt-0.5 font-medium text-foreground">
                            {b.vendor?.businessName || b.consumer?.name || "Event booking"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(b.serviceStartAt).toLocaleDateString("en-IN")} · {formatMinorInr(b.totalAmountMinor)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => restoreItem("bookings", b.id)}>
                            <RotateCcw className="size-3.5" /> Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => permanentDeleteItem("bookings", b.id)}
                          >
                            <Trash2 className="size-3.5" /> Permanent delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            <div className="border border-border bg-card p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search client, vendor, event, city, quote title, or BMV reference..."
                    className="pl-9 pr-8"
                    aria-label="Search booking requests, quotations, and bookings"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={sectionFilter} onValueChange={(v) => setSectionFilter(v as typeof sectionFilter)}>
                    <SelectTrigger className="h-9 w-[170px]" aria-label="Filter by section">
                      <SelectValue placeholder="All sections" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All sections</SelectItem>
                      <SelectItem value="ENQUIRIES">Booking requests</SelectItem>
                      <SelectItem value="QUOTATIONS">Quotations</SelectItem>
                      <SelectItem value="BOOKINGS">Bookings</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
                    <SelectTrigger className="h-9 w-[185px]" aria-label="Filter by status">
                      <SelectValue placeholder="All statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All statuses</SelectItem>
                      <SelectItem value="ACTIVE">Active / ongoing</SelectItem>
                      <SelectItem value="ACTION_REQUIRED">Needs action</SelectItem>
                      <SelectItem value="ACCEPTED_CONFIRMED">Accepted &amp; confirmed</SelectItem>
                      <SelectItem value="CLOSED">Cancelled / closed</SelectItem>
                    </SelectContent>
                  </Select>
                  {hasActiveFilter && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSearchQuery("");
                        setSectionFilter("ALL");
                        setStatusFilter("ALL");
                      }}
                    >
                      <X className="size-3.5" /> Reset
                    </Button>
                  )}
                </div>
              </div>
              {hasActiveFilter && (
                <p className="mt-2.5 text-xs text-muted-foreground">
                  Showing {filteredEnquiries.length} request{filteredEnquiries.length === 1 ? "" : "s"} · {filteredQuotations.length} quotation{filteredQuotations.length === 1 ? "" : "s"} · {filteredBookings.length} booking{filteredBookings.length === 1 ? "" : "s"}
                </p>
              )}
            </div>

            {(sectionFilter === "ALL" || sectionFilter === "ENQUIRIES") && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <h2 className="font-serif text-2xl">Booking Requests</h2>
                  {enquiries.length > 0 && (
                    <span className="text-xs text-muted-foreground">{filteredEnquiries.length} of {enquiries.length}</span>
                  )}
                </div>
                <Button variant="outline" size="sm" asChild><Link to="/explore">Find vendors</Link></Button>
              </div>
              {enquiries.length === 0 && enquiriesPagination.totalItems === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No booking requests yet.</p>
              ) : filteredEnquiries.length === 0 ? (
                <div className="mt-4 border border-border bg-card">
                  <p className="p-4 text-sm text-muted-foreground">No booking requests match this page or filter.</p>
                  {enquiriesPagination.totalItems > 0 && (
                    <TablePagination
                      page={enquiriesPagination.page}
                      totalPages={enquiriesPagination.totalPages}
                      totalItems={enquiriesPagination.totalItems}
                      limit={enquiriesLimit}
                      visibleCount={filteredEnquiries.length}
                      isFetching={enquiriesQuery.isFetching}
                      onPageChange={setEnquiriesPage}
                      onLimitChange={(nextLimit) => {
                        setEnquiriesLimit(nextLimit);
                        setEnquiriesPage(1);
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="mt-4 border border-border bg-card">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3">Request</th>
                        <th className="px-4 py-3">Party</th>
                        <th className="px-4 py-3">Date &amp; City</th>
                        <th className="px-4 py-3 text-right">Budget</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredEnquiries.map((enq) => {
                        const isMine = enq.consumerId === user?.id;
                        const hasAcceptedQuote = acceptedEnquiryIds.has(enq.id);
                        const hasSentQuote = !hasAcceptedQuote && sentEnquiryIds.has(enq.id);
                        const active = ["OPEN", "IN_DISCUSSION"].includes(enq.status) && !hasAcceptedQuote;
                        const isRemovable = REMOVABLE_STATUSES.has(enq.status);
                        return (
                          <Fragment key={enq.id}>
                            <tr className="align-middle hover:bg-muted/20">
                              <td className="px-4 py-3">
                                <p className="font-medium text-foreground">{enq.eventType}</p>
                                <p className="mt-0.5 line-clamp-1 max-w-[280px] text-xs text-muted-foreground" title={enq.requirements}>
                                  {enq.requirements}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                                {isMine ? enq.vendor?.businessName || "Vendor" : enq.consumer?.name || "Client"}
                              </td>
                              <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                                {new Date(enq.eventStartAt).toLocaleDateString("en-IN")} · {enq.eventCity}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                {enq.budgetMinor ? formatMinorInr(enq.budgetMinor) : "—"}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                    hasAcceptedQuote
                                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                      : isRemovable
                                        ? "bg-destructive/10 text-destructive"
                                        : "bg-primary/10 text-primary"
                                  }`}
                                >
                                  {hasAcceptedQuote ? "QUOTE ACCEPTED" : hasSentQuote ? "QUOTE SENT" : enq.status}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                  <Button size="sm" variant="outline" asChild>
                                    <Link to="/messages"><MessageCircle className="size-3.5" /> Messages</Link>
                                  </Button>
                                  {!isMine && active && (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={() => {
                                          setQuoteTotalInput("");
                                          setQuoteAdvanceInput("");
                                          setQuoteFormError("");
                                          setQuoteEnquiryId(quoteEnquiryId === enq.id ? null : enq.id);
                                        }}
                                      >
                                        <Send className="size-3.5" /> {hasSentQuote ? "Send new quote" : "Send quote"}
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
                                  {isRemovable && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                      onClick={() => hideRecord("enquiries", enq.id)}
                                    >
                                      <Trash2 className="size-3.5" /> Delete
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {quoteEnquiryId === enq.id && active && (
                              <tr className="bg-muted/15">
                                <td colSpan={6} className="px-4 py-4">
                                  <form className="space-y-3" onSubmit={(e) => void handleCreateAndSendQuote(e, enq)}>
                                    <div className="space-y-1">
                                      <Label htmlFor={`q-title-${enq.id}`}>Quote title</Label>
                                      <Input id={`q-title-${enq.id}`} name="title" defaultValue={`${enq.eventType} Package`} required />
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-3">
                                      <div className="space-y-1">
                                        <Label htmlFor={`q-total-${enq.id}`}>Total amount (INR)</Label>
                                        <Input
                                          id={`q-total-${enq.id}`}
                                          name="totalInr"
                                          type="number"
                                          min={500}
                                          value={quoteTotalInput}
                                          onChange={(e) => {
                                            setQuoteTotalInput(e.target.value);
                                            setQuoteFormError("");
                                          }}
                                          required
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <Label htmlFor={`q-adv-${enq.id}`}>Advance required (INR)</Label>
                                        <Input
                                          id={`q-adv-${enq.id}`}
                                          name="advanceInr"
                                          type="number"
                                          min={100}
                                          value={quoteAdvanceInput}
                                          onChange={(e) => {
                                            setQuoteAdvanceInput(e.target.value);
                                            setQuoteFormError("");
                                          }}
                                          required
                                        />
                                        {quoteTotalInput.trim() !== "" &&
                                          quoteAdvanceInput.trim() !== "" &&
                                          Number(quoteTotalInput) > 0 &&
                                          Number(quoteAdvanceInput) > Number(quoteTotalInput) && (
                                            <p className="text-xs font-medium text-destructive">
                                              Advance payment cannot be greater than total amount.
                                            </p>
                                          )}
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
                                    </div>
                                    <div className="space-y-1">
                                      <Label htmlFor={`q-req-${enq.id}`}>Service deliverables</Label>
                                      <Textarea id={`q-req-${enq.id}`} name="serviceRequirements" rows={2} minLength={10} defaultValue={enq.requirements} required />
                                    </div>
                                    {quoteFormError && (
                                      <p role="alert" className="text-xs font-medium text-destructive">{quoteFormError}</p>
                                    )}
                                    <div className="flex gap-2">
                                      <Button type="submit" size="sm" disabled={sendingQuote}>
                                        {sendingQuote ? "Sending..." : "Create & send quote"}
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                          setQuoteEnquiryId(null);
                                          setQuoteTotalInput("");
                                          setQuoteAdvanceInput("");
                                          setQuoteFormError("");
                                        }}
                                      >
                                        Cancel
                                      </Button>
                                    </div>
                                  </form>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={enquiriesPagination.page}
                  totalPages={enquiriesPagination.totalPages}
                  totalItems={enquiriesPagination.totalItems}
                  limit={enquiriesLimit}
                  visibleCount={filteredEnquiries.length}
                  isFetching={enquiriesQuery.isFetching}
                  onPageChange={setEnquiriesPage}
                  onLimitChange={(nextLimit) => {
                    setEnquiriesLimit(nextLimit);
                    setEnquiriesPage(1);
                  }}
                />
                </div>
              )}
            </section>
            )}

            {(sectionFilter === "ALL" || sectionFilter === "QUOTATIONS") && (
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-2xl">Quotations</h2>
                {quotations.length > 0 && (
                  <span className="text-xs text-muted-foreground">{filteredQuotations.length} of {quotations.length}</span>
                )}
              </div>
              {quotations.length === 0 && quotationsPagination.totalItems === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No quotations yet.</p>
              ) : filteredQuotations.length === 0 ? (
                <div className="mt-4 border border-border bg-card">
                  <p className="p-4 text-sm text-muted-foreground">No quotations match this page or filter.</p>
                  {quotationsPagination.totalItems > 0 && (
                    <TablePagination
                      page={quotationsPagination.page}
                      totalPages={quotationsPagination.totalPages}
                      totalItems={quotationsPagination.totalItems}
                      limit={quotationsLimit}
                      visibleCount={filteredQuotations.length}
                      isFetching={quotationsQuery.isFetching}
                      onPageChange={setQuotationsPage}
                      onLimitChange={(nextLimit) => {
                        setQuotationsLimit(nextLimit);
                        setQuotationsPage(1);
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="mt-4 border border-border bg-card">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3">Quotation</th>
                        <th className="px-4 py-3">Party</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3 text-right">Advance</th>
                        <th className="px-4 py-3">Policy</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredQuotations.map((q) => {
                        const isRemovable = REMOVABLE_STATUSES.has(q.status);
                        return (
                          <tr key={q.id} className="align-middle hover:bg-muted/20">
                            <td className="px-4 py-3 font-medium text-foreground">{q.title}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {q.vendor?.businessName || q.consumer?.name || "Quotation"}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {formatMinorInr(q.totalAmountMinor)}
                            </td>
                            <td className="px-4 py-3 text-right text-xs text-muted-foreground tabular-nums">
                              {formatMinorInr(q.requiredAdvanceMinor)}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{q.cancellationPolicy}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                  isRemovable
                                    ? "bg-destructive/10 text-destructive"
                                    : q.status === "ACCEPTED"
                                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                      : "bg-primary/10 text-primary"
                                }`}
                              >
                                {q.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap justify-end gap-2">
                                {q.status === "DRAFT" && isVendor && !closedEnquiryIds.has(q.enquiryId) && !acceptedEnquiryIds.has(q.enquiryId) && (
                                  <Button
                                    size="sm"
                                    onClick={() => void runAction(() => workflowApi.sendQuotation(q.id), "Quotation sent to client.")}
                                  >
                                    <Send className="size-3.5" /> Send quote
                                  </Button>
                                )}
                                {q.status === "SENT" && (!isVendor || q.consumer?.id === user?.id) && !closedEnquiryIds.has(q.enquiryId) && !acceptedEnquiryIds.has(q.enquiryId) && (
                                  <>
                                    <Button
                                      size="sm"
                                      onClick={() => void runAction(() => workflowApi.acceptQuotation(q.id), "Quotation accepted and booking created.")}
                                    >
                                      <Check className="size-3.5" /> Accept & book
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => void runAction(() => workflowApi.rejectQuotation(q.id), "Quotation declined.")}
                                    >
                                      <X className="size-3.5" /> Decline
                                    </Button>
                                  </>
                                )}
                                {isRemovable && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => hideRecord("quotations", q.id)}
                                  >
                                    <Trash2 className="size-3.5" /> Delete
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={quotationsPagination.page}
                  totalPages={quotationsPagination.totalPages}
                  totalItems={quotationsPagination.totalItems}
                  limit={quotationsLimit}
                  visibleCount={filteredQuotations.length}
                  isFetching={quotationsQuery.isFetching}
                  onPageChange={setQuotationsPage}
                  onLimitChange={(nextLimit) => {
                    setQuotationsLimit(nextLimit);
                    setQuotationsPage(1);
                  }}
                />
                </div>
              )}
            </section>
            )}

            {(sectionFilter === "ALL" || sectionFilter === "BOOKINGS") && (
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-2xl">Bookings</h2>
                {bookings.length > 0 && (
                  <span className="text-xs text-muted-foreground">{filteredBookings.length} of {bookings.length}</span>
                )}
              </div>
              {bookings.length === 0 && bookingsPagination.totalItems === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No bookings yet.</p>
              ) : filteredBookings.length === 0 ? (
                <div className="mt-4 border border-border bg-card">
                  <p className="p-4 text-sm text-muted-foreground">No bookings match this page or filter.</p>
                  {bookingsPagination.totalItems > 0 && (
                    <TablePagination
                      page={bookingsPagination.page}
                      totalPages={bookingsPagination.totalPages}
                      totalItems={bookingsPagination.totalItems}
                      limit={bookingsLimit}
                      visibleCount={filteredBookings.length}
                      isFetching={bookingsQuery.isFetching}
                      onPageChange={setBookingsPage}
                      onLimitChange={(nextLimit) => {
                        setBookingsLimit(nextLimit);
                        setBookingsPage(1);
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="mt-4 border border-border bg-card">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3">Booking</th>
                        <th className="px-4 py-3">Party</th>
                        <th className="px-4 py-3">Service Date</th>
                        <th className="px-4 py-3 text-right">Total</th>
                        <th className="px-4 py-3 text-right">Paid</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredBookings.map((b) => {
                        const isConsumer = b.consumerId === user?.id;
                        const isRemovable = REMOVABLE_STATUSES.has(b.status);
                        const isPaymentOpen = expandedPaymentId === b.id;
                        const isReviewOpen = reviewBookingId === b.id;
                        const existingReview = reviewByBookingId.get(b.id);

                        return (
                          <Fragment key={b.id}>
                            <tr className="align-middle hover:bg-muted/20">
                              <td className="px-4 py-3">
                                <span className="font-mono text-xs font-semibold text-foreground">{b.bookingReference}</span>
                              </td>
                              <td className="px-4 py-3 font-medium">
                                {b.vendor?.businessName || b.consumer?.name || "Event booking"}
                              </td>
                              <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                                {new Date(b.serviceStartAt).toLocaleDateString("en-IN")}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                {formatMinorInr(b.totalAmountMinor)}
                              </td>
                              <td className="px-4 py-3 text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                {isRemovable ? `— (${b.status})` : formatMinorInr(b.paidAmountMinor)}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-col gap-1">
                                  <span
                                    className={`inline-flex w-fit items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                      isRemovable
                                        ? "bg-destructive/10 text-destructive"
                                        : b.status === "COMPLETED"
                                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                          : "bg-primary/10 text-primary"
                                    }`}
                                  >
                                    {b.status}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">{b.paymentStatus}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center justify-end gap-2">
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
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        void runAction(async () => {
                                          await workflowApi.confirmCompletion(b.id);
                                          setSelectedRating(0);
                                          setHoverRating(0);
                                          setReviewBookingId(b.id);
                                        }, "Booking completed! Share your 5-star rating & review below.")
                                      }
                                    >
                                      Confirm completion
                                    </Button>
                                  )}
                                  {isConsumer && b.status === "COMPLETED" && (
                                    <Button
                                      size="sm"
                                      variant={existingReview ? "ghost" : "outline"}
                                      onClick={() => {
                                        if (!isReviewOpen) {
                                          setSelectedRating(0);
                                          setHoverRating(0);
                                        }
                                        setReviewBookingId(isReviewOpen ? null : b.id);
                                      }}
                                    >
                                      <Star className={`size-3.5 ${existingReview ? "fill-amber-500 text-amber-500" : ""}`} />
                                      {existingReview
                                        ? isReviewOpen
                                          ? "Hide review"
                                          : `Rated ${existingReview.rating}/5`
                                        : isReviewOpen
                                          ? "Close review"
                                          : "Rate & review"}
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant={isConsumer && b.status === "AWAITING_PAYMENT" && !isPaymentOpen ? "default" : "outline"}
                                    onClick={() => setExpandedPaymentId(isPaymentOpen ? null : b.id)}
                                  >
                                    <CreditCard className="size-3.5" />
                                    {isConsumer && b.status === "AWAITING_PAYMENT" ? "Pay" : "Payments"}
                                    {isPaymentOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                                  </Button>
                                  {["PENDING_APPROVAL", "AWAITING_PAYMENT", "CONFIRMED"].includes(b.status) ? (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="min-w-[84px] justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                      onClick={() => void runAction(() => workflowApi.cancelBooking(b.id), "Booking cancelled.")}
                                    >
                                      <X className="size-3.5" /> Cancel
                                    </Button>
                                  ) : isRemovable ? (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="min-w-[84px] justify-center text-destructive hover:bg-destructive/10 hover:text-destructive"
                                      onClick={() => hideRecord("bookings", b.id)}
                                    >
                                      <Trash2 className="size-3.5" /> Delete
                                    </Button>
                                  ) : (
                                    <span className="inline-block min-w-[84px]" aria-hidden="true" />
                                  )}
                                </div>
                              </td>
                            </tr>

                            {isPaymentOpen && (
                              <tr className="bg-muted/15">
                                <td colSpan={7} className="px-4 pb-4 pt-2">
                                  <BookingPaymentPanel
                                    booking={b}
                                    isConsumer={isConsumer}
                                    user={user}
                                    onStatusMessage={setActionNotice}
                                  />
                                </td>
                              </tr>
                            )}

                            {isReviewOpen && (
                              <tr className="bg-muted/15">
                                <td colSpan={7} className="px-4 py-4">
                                  {existingReview ? (
                                    <div className="space-y-2 text-sm">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                          {Array.from({ length: 5 }).map((_, index) => {
                                            const starValue = index + 1;
                                            return (
                                              <Star
                                                key={starValue}
                                                className={`size-4 ${starValue <= existingReview.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30"}`}
                                              />
                                            );
                                          })}
                                          <span className="ml-1 font-semibold">{existingReview.rating}/5</span>
                                        </div>
                                        <span className="text-xs text-muted-foreground">
                                          Submitted {new Date(existingReview.createdAt).toLocaleDateString("en-IN")}
                                        </span>
                                      </div>
                                      {existingReview.title && <p className="font-medium text-foreground">{existingReview.title}</p>}
                                      <p className="text-xs leading-5 text-muted-foreground">{existingReview.comment}</p>
                                      {existingReview.vendorReply && (
                                        <p className="border-l-2 border-primary pl-3 text-xs text-muted-foreground">
                                          <strong className="text-foreground">Vendor reply:</strong> {existingReview.vendorReply}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <form className="space-y-3" onSubmit={submitReview}>
                                      <div className="grid gap-4 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                          <Label>Your rating (out of 5 stars)</Label>
                                          <div className="flex items-center gap-1.5 pt-1" role="radiogroup" aria-label="Star rating">
                                            {[1, 2, 3, 4, 5].map((starValue) => {
                                              const activeStar = starValue <= (hoverRating || selectedRating);
                                              return (
                                                <button
                                                  key={starValue}
                                                  type="button"
                                                  aria-label={`Rate ${starValue} out of 5 stars`}
                                                  aria-pressed={selectedRating === starValue}
                                                  onMouseEnter={() => setHoverRating(starValue)}
                                                  onMouseLeave={() => setHoverRating(0)}
                                                  onClick={() => setSelectedRating(starValue)}
                                                  className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary"
                                                >
                                                  <Star
                                                    className={`size-6 ${activeStar ? "fill-amber-500 text-amber-500" : "text-muted-foreground/35"}`}
                                                  />
                                                </button>
                                              );
                                            })}
                                            <span className="ml-2 text-xs font-medium text-muted-foreground">
                                              {selectedRating > 0
                                                ? `${selectedRating}/5 (${["Poor", "Fair", "Good", "Very Good", "Excellent"][selectedRating - 1]})`
                                                : "No rating"}
                                            </span>
                                          </div>
                                        </div>
                                        <div className="space-y-1">
                                          <Label htmlFor="rev-title">Title (optional)</Label>
                                          <Input id="rev-title" name="title" placeholder="Wonderful experience" />
                                        </div>
                                      </div>
                                      <div className="space-y-1">
                                        <Label htmlFor="rev-comment">Review</Label>
                                        <Textarea id="rev-comment" name="comment" rows={3} minLength={5} placeholder="Share how your event went..." required />
                                      </div>
                                      <div className="flex gap-2">
                                        <Button type="submit" size="sm" disabled={reviewMutation.isPending}>Submit rating &amp; review</Button>
                                        <Button type="button" size="sm" variant="ghost" onClick={() => setReviewBookingId(null)}>Cancel</Button>
                                      </div>
                                    </form>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={bookingsPagination.page}
                  totalPages={bookingsPagination.totalPages}
                  totalItems={bookingsPagination.totalItems}
                  limit={bookingsLimit}
                  visibleCount={filteredBookings.length}
                  isFetching={bookingsQuery.isFetching}
                  onPageChange={setBookingsPage}
                  onLimitChange={(nextLimit) => {
                    setBookingsLimit(nextLimit);
                    setBookingsPage(1);
                  }}
                />
                </div>
              )}
            </section>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
