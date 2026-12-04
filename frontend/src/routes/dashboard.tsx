import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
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
    queryKey: ["notifications"],
    queryFn: () => workflowApi.listNotifications(),
    enabled: isAuthenticated,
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
              <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
                <h2 className="inline-flex items-center gap-2 font-serif text-2xl">
                  <Bell className="size-5 text-primary" /> Notifications ({notificationsQuery.data?.unreadCount ?? 0} unread)
                </h2>
                <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
                  <CheckCheck className="size-4" /> Mark all read
                </Button>
              </div>
              <div className="mt-4 divide-y divide-border">
                {(notificationsQuery.data?.items ?? []).length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">No notifications yet.</p>
                ) : (
                  (notificationsQuery.data?.items ?? []).slice(0, 10).map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-4 py-3">
                      <div>
                        <p className="text-sm font-medium">{n.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{n.body}</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{n.isRead ? "Read" : "Unread"}</span>
                    </div>
                  ))
                )}
              </div>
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
