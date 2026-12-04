import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  Check,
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
import { useAuth } from "@/hooks/use-auth";
import { formatRupees, type Vendor } from "@/lib/marketplace-data";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" aria-label="BookMyVendor home" className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="size-10 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M20 14H34C40.5 14 44.5 17.5 44.5 22.8C44.5 26.8 41.8 29.8 37.5 31C42.5 32 46 35.6 46 40.8C46 46.8 41.2 50.5 34 50.5H20C16.7 50.5 14 47.8 14 44.5V20C14 16.7 16.7 14 20 14Z"
          stroke="#8C3B2B"
          strokeWidth="5.5"
          strokeLinejoin="round"
        />
        <path
          d="M21 31L28.5 38.5L47 19"
          stroke="#8C3B2B"
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M50 34L51.5 37.5L55 39L51.5 40.5L50 44L48.5 40.5L45 39L48.5 37.5L50 34Z"
          fill="#8C3B2B"
        />
      </svg>
      <span className={`font-serif text-2xl font-semibold text-foreground ${compact ? "hidden sm:block" : ""}`}>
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
  const activeNav = navigation.findIndex((item) => item.to === pathname);
  const indicatorNav = hoveredNav ?? activeNav;
  const { user, isAuthenticated, signOut, isSigningOut } = useAuth();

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
          {isAuthenticated && user ? (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/dashboard">Dashboard</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/bookings">Bookings</Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/messages">Messages</Link>
              </Button>
              {user.roles?.includes("VENDOR") && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/vendor/dashboard">Studio</Link>
                </Button>
              )}
              <span className="px-2 text-sm text-muted-foreground">{user.name}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={isSigningOut}
                onClick={() => void signOut()}
              >
                {isSigningOut ? "Signing out..." : "Sign out"}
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
          <Button variant="ghost" className="justify-start" asChild>
            <Link to="/join/vendor">Become a vendor</Link>
          </Button>
          <Button variant="ghost" className="justify-start" asChild>
            <Link to="/login">Log in</Link>
          </Button>
          <Button className="mt-2" asChild>
            <Link to="/join">Get started <ArrowRight /></Link>
          </Button>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
        <BrandMark />
        <p className="text-sm text-muted-foreground">Good people make unforgettable days.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <Link to="/explore" className="transition-colors hover:text-foreground">Explore</Link>
          <Link to="/how-it-works" className="transition-colors hover:text-foreground">How it works</Link>
          <Link to="/join/vendor" className="transition-colors hover:text-foreground">For vendors</Link>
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
            <h3 className="mt-1 truncate font-serif text-xl font-semibold text-foreground">{vendor.name}</h3>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-sm font-semibold">
            <Star className="size-4 fill-accent text-accent" /> {vendor.rating.toFixed(1)}
          </span>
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
