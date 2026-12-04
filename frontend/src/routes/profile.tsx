import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BadgeCheck,
  CalendarDays,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Sparkles,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SiteFooter, SiteHeader } from "@/components/marketplace/shared";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "My Profile | BookMyVendor" },
      { name: "description", content: "Manage your client profile details, city, and celebration preferences on BookMyVendor." },
    ],
  }),
  component: ClientProfilePage,
});

function ClientProfilePage() {
  const { user } = useSession();
  const [fullName, setFullName] = useState("Ananya Kapoor");
  const [email, setEmail] = useState("ananya@example.com");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [city, setCity] = useState("Mumbai, Maharashtra");
  const [eventType, setEventType] = useState("Wedding");
  const [saving, setSaving] = useState(false);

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
    window.setTimeout(() => {
      setSaving(false);
      toast.success("Client profile details updated.");
    }, 450);
  }

  return (
    <div>
      <SiteHeader />
      <main className="min-h-screen bg-background">
        <section className="border-b border-border bg-secondary/55">
          <div className="mx-auto max-w-[1160px] px-5 py-9 sm:px-8 lg:px-12">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.13em] text-primary">
              <Sparkles className="size-3.5" /> Client Account
            </p>
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <span className="flex size-16 shrink-0 items-center justify-center rounded-full border border-border bg-card font-serif text-2xl font-semibold text-primary shadow-xs">
                  {user?.image ? (
                    <img src={user.image} alt={fullName} className="size-full rounded-full object-cover" />
                  ) : (
                    initials
                  )}
                </span>
                <div>
                  <h1 className="font-serif text-3xl font-medium text-foreground sm:text-4xl">{fullName}</h1>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><Mail className="size-3.5" /> {email}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-olive">
                      <BadgeCheck className="size-3.5" /> Verified Client
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="bg-card" asChild>
                  <Link to="/bookings"><CalendarDays className="size-4" /> My Bookings</Link>
                </Button>
                <Button variant="outline" size="sm" className="bg-card" asChild>
                  <Link to="/messages"><MessageCircle className="size-4" /> Messages</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1160px] px-5 py-10 sm:px-8 lg:px-12">
          <div className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
            <form onSubmit={handleSave} className="space-y-6 border border-border bg-card p-6 sm:p-8">
              <div className="border-b border-border pb-4">
                <h2 className="font-serif text-2xl font-medium">Personal &amp; Event Details</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Keep your contact and celebration preferences updated so vendors can send accurate quotes.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client-name">Full name</Label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="client-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="client-email">Email address</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="client-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="client-phone">Phone number</Label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="client-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="client-city">City / Region</Label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="client-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="pl-9"
                    />
                  </div>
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
                  <Save className="size-4" /> {saving ? "Saving..." : "Save profile"}
                </Button>
              </div>
            </form>

            <aside className="space-y-5">
              <div className="border border-border bg-card p-6">
                <h3 className="font-serif text-xl font-medium">Quick Actions</h3>
                <div className="mt-4 grid gap-2.5">
                  <Button variant="outline" className="justify-start" asChild>
                    <Link to="/explore">Explore verified vendors</Link>
                  </Button>
                  <Button variant="outline" className="justify-start" asChild>
                    <Link to="/bookings">View bookings &amp; quotes</Link>
                  </Button>
                  <Button variant="outline" className="justify-start" asChild>
                    <Link to="/messages">Open vendor messages</Link>
                  </Button>
                </div>
              </div>
            </aside>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
