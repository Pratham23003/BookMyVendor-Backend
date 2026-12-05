import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { BrandMark, SiteFooter } from "@/components/marketplace/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Client Profile | BookMyVendor" },
      { name: "description", content: "Manage your client profile, city, and celebration preferences on BookMyVendor." },
    ],
  }),
  component: ClientProfilePage,
});

function ClientProfilePage() {
  const { user } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    if (user?.role?.toUpperCase() === "VENDOR") {
      void navigate({ to: "/vendor/profile", replace: true });
    }
  }, [navigate, user?.role]);
  const [fullName, setFullName] = useState(() => user?.name ?? "");
  const [email, setEmail] = useState(() => user?.email ?? "");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [city, setCity] = useState("Mumbai, Maharashtra");
  const [eventType, setEventType] = useState("Wedding");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("bookmyvendor-client-profile");
      if (raw) {
        const saved = JSON.parse(raw) as Partial<{
          fullName: string;
          phone: string;
          city: string;
          eventType: string;
        }>;
        if (saved.fullName) setFullName(saved.fullName);
        if (saved.phone) setPhone(saved.phone);
        if (saved.city) setCity(saved.city);
        if (saved.eventType) setEventType(saved.eventType);
      }
    } catch {
      /* Ignore storage errors */
    }
  }, []);

  useEffect(() => {
    if (user) {
      if (user.name) setFullName(user.name);
      if (user.email) setEmail(user.email);
    }
  }, [user]);

  const initials = fullName
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      localStorage.setItem(
        "bookmyvendor-client-profile",
        JSON.stringify({ fullName, phone, city, eventType }),
      );
    } catch {
      /* Ignore storage errors */
    }
    window.setTimeout(() => {
      setSaving(false);
      toast.success("Client profile details updated.");
    }, 300);
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card px-5">
        <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between">
          <BrandMark />
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Go to Home Page
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-5 py-7 sm:px-8 lg:px-12 lg:py-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">CLIENT VIEW</p>
            <h1 className="mt-1 font-serif text-3xl font-medium sm:text-4xl">Your profile</h1>
          </div>
          <span className="inline-flex items-center gap-1.5 border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
            <BadgeCheck className="size-3.5 text-olive" /> Verified client account
          </span>
        </div>

        <section className="border border-border bg-card p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
                Client
              </p>
              <h2 className="mt-1.5 font-serif text-3xl font-medium text-foreground sm:text-4xl">
                {fullName || "Client Profile"}
              </h2>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="size-3.5 text-primary" /> {city}
              </p>
            </div>
            <span className="flex size-16 shrink-0 items-center justify-center rounded-full border border-border bg-secondary font-serif text-xl font-semibold text-secondary-foreground">
              {initials || "C"}
            </span>
          </div>
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border pb-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><Mail className="size-3.5 text-primary" /> {email}</span>
          <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5 text-primary" /> {phone}</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-olive" /> Better Auth session active</span>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
          <form onSubmit={handleSave} className="space-y-6 border border-border bg-card p-6 sm:p-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">ABOUT</p>
              <h3 className="mt-1 font-serif text-2xl font-medium">A little about your celebration.</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Keep your contact and celebration preferences updated so vendors can prepare accurate quotes.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="client-name">Full name</Label>
                <Input id="client-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-email">Email address</Label>
                <Input id="client-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-phone">Phone number</Label>
                <Input id="client-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-city">Base city</Label>
                <Input id="client-city" value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2 sm:max-w-xs">
              <Label>Primary event type</Label>
              <Select value={eventType} onValueChange={setEventType}>
                <SelectTrigger aria-label="Primary event type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["Wedding", "Engagement", "Birthday", "Corporate", "Anniversary", "Social Gathering"].map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end border-t border-border pt-5">
              <Button type="submit" disabled={saving} className="gap-2 px-6">
                <Save className="size-4" /> {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>

          <aside className="space-y-5">
            <div className="border border-border bg-card p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">CELEBRATIONS</p>
              <h3 className="mt-1 font-serif text-2xl font-medium">Manage your plans.</h3>
              <div className="mt-5 grid gap-2.5 border-t border-border pt-4">
                <Button variant="outline" className="justify-start gap-2" asChild>
                  <Link to="/bookings"><CalendarDays className="size-4" /> My Bookings &amp; Quotes</Link>
                </Button>
                <Button variant="outline" className="justify-start gap-2" asChild>
                  <Link to="/messages"><MessageCircle className="size-4" /> Vendor Messages</Link>
                </Button>
                <Button className="justify-start" asChild>
                  <Link to="/explore">Explore Verified Vendors</Link>
                </Button>
              </div>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
