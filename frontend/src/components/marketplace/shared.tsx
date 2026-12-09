import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flower2,
  Heart,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AUTH_QUERY_KEY } from "@/hooks/use-auth";
import { useSession } from "@/hooks/use-session";
import { workflowApi } from "@/lib/workflow-api";
import brandLogoMark from "@/assets/bookmyvendor-mark.png";
import { formatRupees, formatVendorRating, hasVendorRating, type Vendor } from "@/lib/marketplace-data";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" aria-label="BookMyVendor home" className="inline-flex items-center gap-2">
      <img
        src={brandLogoMark}
        alt=""
        aria-hidden="true"
        className="-mt-1 size-9 shrink-0 object-contain mix-blend-multiply"
      />
      <span className={`translate-y-[1px] font-serif text-2xl font-semibold leading-none tracking-tight text-foreground ${compact ? "hidden sm:block" : ""}`}>
        BookMy<span className="text-primary">Vendor</span>
      </span>
    </Link>
  );
}

const navigation = [
  { label: "Home", to: "/" as const },
  { label: "Explore vendors", to: "/explore" as const },
  { label: "How it works", to: "/how-it-works" as const },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<number | null>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const navRef = useRef<HTMLElement | null>(null);
  const navLinkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const queryClient = useQueryClient();
  const { user, loading, logout } = useSession();

  async function handleLogout() {
    await logout();
    queryClient.setQueryData(AUTH_QUERY_KEY, null);
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    setMenuOpen(false);
  }

  function prefetchMessages() {
    void queryClient.prefetchQuery({
      queryKey: ["conversations"],
      queryFn: () => workflowApi.listConversations(),
      staleTime: 30_000,
    });
  }
  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((part) => part.charAt(0))
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";
  const activeNav = navigation.findIndex((item) => item.to === pathname);
  const indicatorNav = hoveredNav ?? activeNav;

  useEffect(() => {
    const moveIndicator = () => {
      const nav = navRef.current;
      const link = indicatorNav >= 0 ? navLinkRefs.current[indicatorNav] : null;
      if (!nav || !link) {
        setIndicator({ left: 0, width: 0 });
        return;
      }
      const navBounds = nav.getBoundingClientRect();
      const linkBounds = link.getBoundingClientRect();
      setIndicator({ left: linkBounds.left - navBounds.left, width: linkBounds.width });
    };

    moveIndicator();
    window.addEventListener("resize", moveIndicator);
    return () => window.removeEventListener("resize", moveIndicator);
  }, [indicatorNav, pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-5 px-5 sm:px-8 lg:px-12">
        <BrandMark />
        <nav
          ref={navRef}
          className="relative hidden items-center gap-8 pb-2 md:flex"
          aria-label="Main navigation"
          onMouseLeave={() => setHoveredNav(null)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoveredNav(null);
          }}
        >
          {navigation.map((item, index) => (
            <Link
              key={item.label}
              to={item.to}
              ref={(element) => { navLinkRefs.current[index] = element; }}
              onMouseEnter={() => setHoveredNav(index)}
              onFocus={() => setHoveredNav(index)}
              aria-current={pathname === item.to ? "page" : undefined}
              className={`py-1 text-sm font-medium transition-colors duration-200 ${pathname === item.to || hoveredNav === index ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {item.label}
            </Link>
          ))}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-primary transition-[left,width,opacity] duration-300 ease-out"
            style={{ left: indicator.left, width: indicator.width, opacity: indicator.width ? 1 : 0 }}
          />
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {loading && !user ? (
            <div className="flex items-center gap-2" aria-hidden="true">
              <div className="h-8 w-16 animate-pulse rounded-md bg-muted" />
              <div className="size-9 animate-pulse rounded-full bg-muted" />
            </div>
          ) : user ? (
            <>
              {user.role?.toUpperCase() === "VENDOR" ? (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/vendor/dashboard">Studio</Link>
                </Button>
              ) : (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/dashboard">Dashboard</Link>
                </Button>
              )}
              <Button variant="ghost" size="sm" asChild>
                <Link to="/bookings">Bookings</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild onMouseEnter={prefetchMessages} onFocus={prefetchMessages}>
                <Link to="/messages">Messages</Link>
              </Button>
              <div className="group relative">
                <Link
                  to={user.role?.toUpperCase() === "VENDOR" ? "/vendor/profile" : "/profile"}
                  title={user.name}
                  aria-label={`Signed in as ${user.name}`}
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-secondary text-sm font-semibold text-secondary-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                >
                  {user.image ? (
                    <img src={user.image} alt={user.name} className="size-full rounded-full object-cover" />
                  ) : (
                    userInitials
                  )}
                </Link>
                <span
                  role="tooltip"
                  className="pointer-events-none absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1 text-xs font-medium text-background opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  {user.name}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/join/vendor">Become a vendor</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Log in</Link>
              </Button>
              <Button size="sm" className="ml-1 h-10 rounded-full px-5" asChild>
                <Link to="/join">Get started <ArrowRight className="size-4" /></Link>
              </Button>
            </>
          )}
        </div>
        <Button
          className="md:hidden"
          variant="ghost"
          size="icon"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X /> : <Menu />}
        </Button>
      </div>
      {menuOpen && (
        <nav className="grid gap-1 border-t border-border bg-background px-5 py-4 md:hidden" aria-label="Mobile navigation">
          {navigation.map((item) => (
            <Button key={item.label} variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
              <Link to={item.to}>{item.label}</Link>
            </Button>
          ))}
          {user ? (
            <>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to={user.role?.toUpperCase() === "VENDOR" ? "/vendor/dashboard" : "/dashboard"}>
                  {user.role?.toUpperCase() === "VENDOR" ? "Studio" : "Dashboard"}
                </Link>
              </Button>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to="/bookings">Bookings</Link>
              </Button>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to="/messages">Messages</Link>
              </Button>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to={user.role?.toUpperCase() === "VENDOR" ? "/vendor/profile" : "/profile"}>My profile</Link>
              </Button>
              <Button variant="ghost" className="justify-start" onClick={() => void handleLogout()}>
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to="/join/vendor">Become a vendor</Link>
              </Button>
              <Button variant="ghost" className="justify-start" asChild onClick={() => setMenuOpen(false)}>
                <Link to="/login">Log in</Link>
              </Button>
              <Button className="mt-2" asChild onClick={() => setMenuOpen(false)}>
                <Link to="/join">Get started <ArrowRight /></Link>
              </Button>
            </>
          )}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  const { user, loading } = useSession();

  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
        <BrandMark />
        <p className="text-sm text-muted-foreground">Good people make unforgettable days.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Link to="/explore" className="transition-colors hover:text-foreground">Explore</Link>
          <Link to="/how-it-works" className="transition-colors hover:text-foreground">How it works</Link>
          {!loading && !user && (
            <Link to="/join/vendor" className="transition-colors hover:text-foreground">For vendors</Link>
          )}
        </div>
      </div>
    </footer>
  );
}

export function SearchPanel({ className = "" }: { className?: string }) {
  const navigate = useNavigate();
  const [service, setService] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void navigate({
      to: "/explore",
      search: {
        q: service.trim() || undefined,
        location: location.trim() || undefined,
        date: date || undefined,
      },
    });
  }

  return (
    <form
      className={`grid gap-4 border border-border bg-card p-4 shadow-marketplace sm:grid-cols-2 sm:p-5 lg:grid-cols-[1.4fr_1fr_0.85fr_auto] lg:items-end ${className}`}
      onSubmit={submitSearch}
      aria-label="Search event vendors"
    >
      <div className="space-y-2">
        <Label htmlFor="search-service" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What are you looking for?</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="search-service"
            value={service}
            onChange={(event) => setService(event.target.value)}
            placeholder="Photographer, caterer, decorator…"
            className="h-12 border-0 bg-muted pl-10 shadow-none focus-visible:ring-1"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="search-location" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Where</Label>
        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="search-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="City or region"
            className="h-12 border-0 bg-muted pl-10 shadow-none focus-visible:ring-1"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="search-date" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Event date <span className="normal-case tracking-normal">(optional)</span></Label>
        <div className="relative">
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="search-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-12 border-0 bg-muted pl-10 pr-2 shadow-none focus-visible:ring-1"
          />
        </div>
      </div>
      <Button type="submit" className="h-12 px-7">
        Find vendors <ArrowRight className="size-4" />
      </Button>
    </form>
  );
}

export function VendorCard({ vendor }: { vendor: Vendor }) {
  const [saved, setSaved] = useState(false);

  return (
    <article className="group overflow-hidden border border-border bg-card transition-shadow duration-300 hover:shadow-marketplace">
      <div className="relative aspect-[1.42/1] overflow-hidden bg-muted">
        <Link to="/vendors/$vendorId" params={{ vendorId: vendor.id }} aria-label={`View ${vendor.name}`}>
          <img
            src={vendor.cover}
            alt={`${vendor.category} portfolio by ${vendor.name}`}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
          />
        </Link>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="absolute right-3 top-3 size-9 rounded-full bg-card/95"
          aria-label={saved ? `Remove ${vendor.name} from saved vendors` : `Save ${vendor.name}`}
          aria-pressed={saved}
          onClick={() => setSaved((value) => !value)}
        >
          <Heart className={`size-4 ${saved ? "fill-primary text-primary" : ""}`} />
        </Button>
        {vendor.available && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 bg-card/95 px-2.5 py-1 text-xs font-medium text-foreground">
            <span className="size-1.5 rounded-full bg-success" /> Available for enquiries
          </span>
        )}
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">{vendor.category}</p>
            <h3 className="mt-1 flex items-center gap-1.5 truncate font-serif text-xl font-semibold text-foreground">
              <span className="truncate">{vendor.name}</span>
              {vendor.verified && (
                <BadgeCheck className="size-4 shrink-0 text-olive" aria-label="GST Verified" />
              )}
            </h3>
          </div>
          {(() => {
            const rated = hasVendorRating(vendor.rating, vendor.reviewCount);
            return (
              <span className={`inline-flex shrink-0 items-center gap-1 pt-0.5 text-sm ${rated ? "font-semibold" : "font-medium text-muted-foreground"}`}>
                <Star className={`size-4 ${rated ? "fill-accent text-accent" : "text-muted-foreground/50"}`} />
                {formatVendorRating(vendor.rating, vendor.reviewCount)}
              </span>
            );
          })()}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-3.5" />{vendor.location}</p>
        <p className="line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">{vendor.description}</p>
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div>
            <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">Starting at</span>
            <span className="font-semibold text-foreground">{formatRupees(vendor.price)}</span>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/vendors/$vendorId" params={{ vendorId: vendor.id }}>View profile <ArrowRight className="size-3.5" /></Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

export function TrustNote({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 text-xs ${light ? "text-white/80" : "text-muted-foreground"}`}>
      <ShieldCheck className={`size-4 ${light ? "text-accent" : "text-olive"}`} /> Independent professionals, thoughtfully discovered
    </span>
  );
}

export function InlineCheck({ children }: { children: string }) {
  return <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Check className="size-4 text-olive" />{children}</span>;
}

export function TablePagination({
  page,
  totalPages,
  totalItems,
  limit,
  visibleCount,
  isFetching = false,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  limit: number;
  visibleCount?: number;
  isFetching?: boolean;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}) {
  const safeTotalPages = Math.max(1, totalPages);
  const canPrev = page > 1;
  const canNext = page < safeTotalPages;
  const start = totalItems === 0 ? 0 : (page - 1) * limit + 1;
  const end = totalItems === 0 ? 0 : Math.min(page * limit, totalItems);

  const pageNumbers: number[] = [];
  const startPage = Math.max(1, page - 2);
  const endPage = Math.min(safeTotalPages, startPage + 4);
  const adjustedStart = Math.max(1, endPage - 4);
  for (let p = adjustedStart; p <= endPage; p += 1) {
    pageNumbers.push(p);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          {totalItems > 0
            ? `Showing ${start}–${end} of ${totalItems} · Page ${page} of ${safeTotalPages}`
            : `Page ${page} of ${safeTotalPages}`}
          {visibleCount !== undefined && visibleCount !== (end - start + (totalItems > 0 ? 1 : 0))
            ? ` (${visibleCount} shown on page)`
            : ""}
          {isFetching ? " · Updating..." : ""}
        </span>
        {onLimitChange && (
          <div className="flex items-center gap-1.5">
            <span>Rows:</span>
            <Select value={String(limit)} onValueChange={(v) => onLimitChange(Number(v))}>
              <SelectTrigger className="h-7 w-[68px] text-xs" aria-label="Rows per page">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          disabled={!canPrev}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" /> Prev
        </Button>
        {pageNumbers.map((num) => (
          <Button
            key={num}
            type="button"
            size="sm"
            variant={num === page ? "default" : "ghost"}
            className="h-7 min-w-7 px-2 text-xs"
            onClick={() => onPageChange(num)}
          >
            {num}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          disabled={!canNext}
          onClick={() => onPageChange(page + 1)}
        >
          Next <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
