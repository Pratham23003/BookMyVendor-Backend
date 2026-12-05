import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, CheckCheck, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SiteFooter, SiteHeader, TablePagination } from "@/components/marketplace/shared";
import { useAuth } from "@/hooks/use-auth";
import { ApiClientError } from "@/lib/api-client";
import { formatMinorInr, workflowApi } from "@/lib/workflow-api";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | BookMyVendor" },
      { name: "description", content: "Track enquiries, bookings, spend, earnings, and notifications." },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const isVendor = Boolean(user?.roles?.includes("VENDOR"));
  const [notifSearch, setNotifSearch] = useState("");
  const [notifFilter, setNotifFilter] = useState<"ALL" | "UNREAD" | "READ">("ALL");
  const [notifPage, setNotifPage] = useState(1);
  const [notifLimit, setNotifLimit] = useState(10);

  useEffect(() => {
    setNotifPage(1);
  }, [notifFilter, notifSearch]);

  const consumerQuery = useQuery({
    queryKey: ["dashboard", "consumer"],
    queryFn: () => workflowApi.getConsumerDashboard(),
    enabled: isAuthenticated,
    retry: false,
  });

  const vendorQuery = useQuery({
    queryKey: ["dashboard", "vendor"],
    queryFn: async () => {
      try {
        return await workflowApi.getVendorDashboard();
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 404 || err.status === 403)) {
          return null;
        }
        throw err;
      }
    },
    enabled: isAuthenticated && isVendor,
    retry: false,
  });

  const notificationsQuery = useQuery({
    queryKey: ["notifications", notifPage, notifLimit, notifFilter],
    queryFn: () =>
      workflowApi.listNotifications({
        page: notifPage,
        limit: notifLimit,
        ...(notifFilter === "UNREAD" ? { unreadOnly: true } : {}),
      }),
    enabled: isAuthenticated,
    placeholderData: (prev) => prev,
    retry: false,
  });

  async function markAllRead() {
    await workflowApi.markAllNotificationsRead();
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <div>
      <SiteHeader />
      <main className="mx-auto min-h-[75vh] max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Overview</p>
            <h1 className="mt-2 font-serif text-3xl font-medium sm:text-4xl">Your Dashboard</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link to="/bookings">Quotations & Bookings</Link></Button>
            <Button variant="outline" asChild><Link to="/messages">Messages</Link></Button>
          </div>
        </div>

        {authLoading ? (
          <div className="h-[320px] animate-pulse border border-border bg-muted/40" />
        ) : !isAuthenticated ? (
          <div className="border border-border bg-card p-8 text-center">
            <h2 className="font-serif text-2xl">Sign in to view your dashboard</h2>
            <Button className="mt-5" asChild><Link to="/login">Sign in</Link></Button>
          </div>
        ) : (
          <div className="space-y-8">
            {consumerQuery.data && (
              <section>
                <h2 className="font-serif text-2xl">Consumer Summary (Last {consumerQuery.data.periodDays ?? 30} Days)</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard label="Enquiries" value={String(consumerQuery.data.enquiries?.total ?? 0)} />
                  <StatCard label="Active Quotes" value={String(consumerQuery.data.quotations?.activeAwaitingResponseCount ?? consumerQuery.data.quotations?.activeSentCount ?? 0)} />
                  <StatCard label="Total Bookings" value={String(consumerQuery.data.bookings?.total ?? 0)} />
                  <StatCard label="Net Spend" value={formatMinorInr(consumerQuery.data.payments?.netSpentMinor ?? consumerQuery.data.spend?.netSpendMinor ?? 0)} />
                </div>
              </section>
            )}

            {vendorQuery.data && (
              <section>
                <h2 className="font-serif text-2xl">Vendor Studio Summary — {vendorQuery.data.profile?.businessName ?? vendorQuery.data.vendor?.businessName ?? "Studio"}</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard label="Verification" value={vendorQuery.data.profile?.verificationStatus ?? vendorQuery.data.vendor?.verificationStatus ?? "UNVERIFIED"} />
                  <StatCard label="Vendor Bookings" value={String(vendorQuery.data.bookings?.total ?? 0)} />
                  <StatCard label="Available Earnings" value={formatMinorInr(vendorQuery.data.earnings?.availableNetMinor ?? 0)} />
                  <StatCard label="Settled Earnings" value={formatMinorInr(vendorQuery.data.earnings?.settledNetMinor ?? 0)} />
                </div>
              </section>
            )}

            <section className="border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                <h2 className="inline-flex items-center gap-2 font-serif text-2xl">
                  <Bell className="size-5 text-primary" /> Notifications ({notificationsQuery.data?.unreadCount ?? 0} unread)
                </h2>
                <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
                  <CheckCheck className="size-4" /> Mark all read
                </Button>
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={notifSearch}
                    onChange={(e) => setNotifSearch(e.target.value)}
                    placeholder="Search notifications by title or message..."
                    className="pl-9 pr-8"
                    aria-label="Search notifications"
                  />
                  {notifSearch && (
                    <button
                      type="button"
                      onClick={() => setNotifSearch("")}
                      aria-label="Clear notification search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
                <Select value={notifFilter} onValueChange={(v) => setNotifFilter(v as typeof notifFilter)}>
                  <SelectTrigger className="h-9 w-[150px]" aria-label="Filter notifications by read status">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All</SelectItem>
                    <SelectItem value="UNREAD">Unread</SelectItem>
                    <SelectItem value="READ">Read</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="mt-4 divide-y divide-border">
                {(() => {
                  const rawNotifications = notificationsQuery.data?.items ?? [];
                  const q = notifSearch.trim().toLowerCase();
                  const filteredNotifications = rawNotifications.filter((n) => {
                    if (notifFilter === "UNREAD" && n.isRead) return false;
                    if (notifFilter === "READ" && !n.isRead) return false;
                    if (!q) return true;
                    return `${n.title} ${n.body}`.toLowerCase().includes(q);
                  });
                  if (rawNotifications.length === 0) {
                    return <p className="py-4 text-sm text-muted-foreground">No notifications yet.</p>;
                  }
                  if (filteredNotifications.length === 0) {
                    return <p className="py-4 text-sm text-muted-foreground">No notifications match this page or filter.</p>;
                  }
                  return filteredNotifications.map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-4 py-3">
                      <div>
                        <p className="text-sm font-medium">{n.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{n.isRead ? "Read" : "Unread"}</span>
                    </div>
                  ));
                })()}
              </div>
              {notificationsQuery.data && (notificationsQuery.data.pagination?.total ?? notificationsQuery.data.items.length) > 0 && (
                <div className="mt-4 -mx-6 -mb-6">
                  <TablePagination
                    page={notificationsQuery.data.pagination?.page ?? notifPage}
                    totalPages={notificationsQuery.data.pagination?.totalPages ?? 1}
                    totalItems={notificationsQuery.data.pagination?.total ?? notificationsQuery.data.items.length}
                    limit={notifLimit}
                    isFetching={notificationsQuery.isFetching}
                    onPageChange={setNotifPage}
                    onLimitChange={(nextLimit) => {
                      setNotifLimit(nextLimit);
                      setNotifPage(1);
                    }}
                  />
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

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border bg-card p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 font-serif text-3xl">{value}</p>
    </div>
  );
}
