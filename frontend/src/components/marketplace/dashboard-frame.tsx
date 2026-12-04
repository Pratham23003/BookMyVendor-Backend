import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Heart,
  Home,
  LayoutDashboard,
  MessageCircle,
  MessageSquareText,
  Settings,
  Star,
  Store,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/marketplace/shared";
import { useSession } from "@/hooks/use-session";

type DashboardRole = "vendor" | "consumer";

const vendorItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "My profile", icon: UserRound },
  { label: "My services", icon: BriefcaseBusiness },
  { label: "Portfolio", icon: Store },
  { label: "Booking requests", icon: ClipboardList },
  { label: "Quotations", icon: MessageSquareText },
  { label: "Messages", icon: MessageCircle, href: "/messages" as const },
  { label: "Reviews", icon: Star },
  { label: "Settings", icon: Settings },
];

const consumerItems = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Explore vendors", icon: Store, href: "/explore" as const },
  { label: "My bookings", icon: CalendarDays },
  { label: "Messages", icon: MessageCircle, href: "/messages" as const },
  { label: "Saved vendors", icon: Heart },
  { label: "Reviews", icon: Star },
  { label: "Settings", icon: Settings },
];

export function DashboardFrame({
  role,
  children,
}: {
  role: DashboardRole;
  children: (activeView: string) => ReactNode;
}) {
  const [activeView, setActiveView] = useState("Overview");
  const { user } = useSession();
  const items = role === "vendor" ? vendorItems : consumerItems;
  const roleLabel = role === "vendor" ? "Vendor studio" : "Your celebrations";
  const accountName = user?.name || (role === "vendor" ? "The Wed Story" : "Ananya Kapoor");
  const initials = accountName
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-border bg-card px-4 sm:px-7">
        <div className="flex items-center gap-4"><BrandMark compact /><span className="hidden border-l border-border pl-4 text-sm text-muted-foreground sm:block">{roleLabel}</span></div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Button variant="outline" size="sm" className="h-9 gap-1.5" asChild>
            <Link to="/">
              <Home className="size-4" />
              <span>Home</span>
            </Link>
          </Button>
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex"><span className="size-2 rounded-full bg-accent" /> Demo data</span>
          <Button variant="ghost" size="icon" aria-label="Notifications"><Bell className="size-4" /></Button>
          <div className="group relative">
            <Link
              to={role === "vendor" ? "/vendor/profile" : "/profile"}
              title={`${accountName} — Profile management`}
              aria-label={`Signed in as ${accountName} — open profile management`}
              className="flex size-9 items-center justify-center rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              {initials}
            </Link>
            <span
              role="tooltip"
              className="pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1 text-xs font-medium text-background opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
            >
              {accountName} · Profile
            </span>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-[1600px] md:min-h-[calc(100vh-68px)] md:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="border-b border-border bg-card md:border-b-0 md:border-r">
          <div className="hidden px-5 pb-3 pt-7 md:block"><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Workspace</p></div>
          <nav className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-col md:overflow-visible md:px-3 md:py-0" aria-label={`${role} dashboard`}>
            {items.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.label;
              const button = (
                <Button
                  type="button"
                  variant={active ? "secondary" : "ghost"}
                  className={`h-10 shrink-0 justify-start gap-3 px-3 text-sm md:w-full ${active ? "font-semibold text-primary" : "text-muted-foreground"}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setActiveView(item.label)}
                >
                  <Icon className="size-4" />{item.label}
                </Button>
              );
              return item.href ? (
                <Link key={item.label} to={item.href} className="shrink-0">{button}</Link>
              ) : (
                <span key={item.label} className="shrink-0">{button}</span>
              );
            })}
          </nav>
          <div className="hidden px-5 pb-6 pt-8 md:block">
            <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="size-4" /> Back to marketplace</Link>
          </div>
        </aside>
        <main className="min-w-0 px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">BookMyVendor / {roleLabel}</p><p className="mt-1 text-xs text-muted-foreground">A preview workspace with sample content</p></div>
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" asChild><Link to="/messages"><MessageCircle className="size-4" /> Messages</Link></Button>
          </div>
          {children(activeView)}
          <div className="mt-10 flex items-center gap-2 border-t border-border pt-5 text-xs text-muted-foreground"><ChartNoAxesCombined className="size-4" /> Demo workspace — activity shown here is illustrative.</div>
        </main>
      </div>
    </div>
  );
}