import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Flower2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import authCoupleHero from "@/assets/auth-couple-hero.jpg";
import { AUTH_QUERY_KEY } from "@/hooks/use-auth";
import { refreshSession } from "@/hooks/use-session";
import { isValidGstin, onboardVendor, requestPasswordReset, signInEmail, signInGoogle, signUpEmail } from "@/lib/api";
import { marketplaceApi } from "@/lib/marketplace-api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { vendorCategories } from "@/lib/marketplace-data";

type AccountRole = "consumer" | "vendor";

export function AuthExperience({
  mode,
  initialRole,
}: {
  mode: "register" | "login";
  initialRole: AccountRole;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<AccountRole>(initialRole);
  const [serviceCategory, setServiceCategory] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const registering = mode === "register";

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? loginEmail).trim();
    const password = String(formData.get("password") ?? "");

    if (!registering && forgotMode) {
      if (!email) {
        setNotice("Enter your email address to receive a password reset link.");
        return;
      }
      setSubmitting(true);
      setNotice("");
      try {
        const res = await requestPasswordReset(email);
        const msg =
          res?.message || "If an account exists for that email, a password reset link has been sent.";
        toast.success(msg, { duration: 4000 });
        setNotice(msg);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Could not send password reset email.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (registering && password !== String(formData.get("confirmPassword") ?? "")) {
      setNotice("Those passwords do not match. Please check and try again.");
      return;
    }
    if (registering && role === "vendor" && !serviceCategory) {
      setNotice("Choose a service category to continue.");
      return;
    }
    const rawGstin = registering && role === "vendor" ? String(formData.get("gstin") ?? "").trim().toUpperCase() : "";
    if (rawGstin && !isValidGstin(rawGstin)) {
      setNotice("Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or leave it blank.");
      return;
    }

    setSubmitting(true);
    setNotice("");
    try {
      if (registering) {
        const name = String(formData.get("fullName") ?? "").trim() || "User";
        await signUpEmail({ name, email, password });
        if (role === "vendor") {
          const businessName = String(formData.get("businessName") ?? "").trim() || name;
          const city = String(formData.get("city") ?? "").trim() || "Mumbai";
          const phoneNumber = String(formData.get("phone") ?? "").trim() || "+91 98765 43210";
          const gstin = rawGstin || undefined;
          const payload = {
            businessName,
            description: `${businessName} — ${serviceCategory} services on BookMyVendor.`,
            contactEmail: email,
            phoneNumber,
            addressLine: `${city} service area`,
            city,
            state: "Maharashtra",
            postalCode: "400001",
            country: "India",
            ...(gstin ? { gstin } : {}),
          };
          try {
            localStorage.setItem(
              "bookmyvendor-pending-vendor-onboard",
              JSON.stringify(payload),
            );
          } catch {
            /* Ignore storage errors */
          }
        }
        const msg =
          "Sign up successful! Please verify your email inbox, then sign in.";
        toast.success(msg, { duration: 3500 });
        setNotice(msg);
        window.setTimeout(() => {
          void navigate({ to: "/login" });
        }, 3500);
        return;
      }
      await signInEmail({ email, password });
      let isVendorLogin = false;
      const pending = (() => {
        try {
          return localStorage.getItem("bookmyvendor-pending-vendor-onboard");
        } catch {
          return null;
        }
      })();
      if (pending) {
        try {
          const payload = JSON.parse(pending) as Parameters<typeof onboardVendor>[0];
          await onboardVendor(payload);
          localStorage.removeItem("bookmyvendor-pending-vendor-onboard");
          isVendorLogin = true;
        } catch (onboardErr) {
          const msg = onboardErr instanceof Error ? onboardErr.message : "";
          if (msg.toLowerCase().includes("already owns a vendor")) {
            localStorage.removeItem("bookmyvendor-pending-vendor-onboard");
            isVendorLogin = true;
          } else {
            await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
            await refreshSession();
            setNotice(msg || "Signed in, but vendor onboarding could not finish. Please complete your studio setup.");
            setSubmitting(false);
            return;
          }
        }
      }
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
      const resolvedUser = await refreshSession();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["vendors", "me"] }),
      ]);
      toast.success("Signed in successfully! Welcome back.", { duration: 3500 });
      const isVendorAccount = isVendorLogin || resolvedUser?.role?.toUpperCase() === "VENDOR";
      let targetRoute: "/" | "/vendor/dashboard" | "/bookings" = "/";
      if (isVendorAccount) {
        try {
          const myVendor = await marketplaceApi.getMyVendorProfile();
          targetRoute = myVendor.vendor?.isPublished ? "/bookings" : "/vendor/dashboard";
        } catch {
          targetRoute = "/vendor/dashboard";
        }
      }
      void navigate({ to: targetRoute });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleAuth() {
    setSubmitting(true);
    setNotice("");
    try {
      const target = registering && role === "vendor" ? "/vendor/onboarding" : "/";
      await signInGoogle(target);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Google sign-in is not configured on the backend yet.");
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-background lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-secondary lg:block">
        <img
          src={authCoupleHero}
          alt="An engaged couple planning event details and floral arrangements together"
          className="absolute inset-0 size-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/20" />
        <div className="absolute left-10 top-8 z-10"><Link to="/" className="inline-flex items-center gap-2 text-sm text-card"><ArrowLeft className="size-4" /> Back to BookMyVendor</Link></div>
        <div className="absolute inset-x-10 bottom-12 z-10 max-w-xl text-card">
          <span className="mb-5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]"><Flower2 className="size-4" /> For the days worth remembering</span>
          <h1 className="font-serif text-5xl leading-[1.05]">Good people make unforgettable days.</h1>
          <p className="mt-4 max-w-md text-base leading-7 text-card/85">Meet the event professionals who will make your celebration feel unmistakably yours.</p>
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-5 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between lg:hidden">
          <Link to="/" className="font-serif text-xl font-semibold">BookMy<span className="text-primary">Vendor</span></Link>
          <Button variant="ghost" size="sm" asChild><Link to="/">Back to site</Link></Button>
        </div>
        <div className="mx-auto flex w-full max-w-[470px] flex-1 flex-col justify-center py-12">
          <div className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">
              {registering ? "A thoughtful place to begin" : forgotMode ? "Account recovery" : "Welcome back"}
            </p>
            <h2 className="mt-3 font-serif text-4xl font-medium text-foreground">
              {registering
                ? role === "vendor"
                  ? "Join as a vendor"
                  : "Make room for good things."
                : forgotMode
                  ? "Reset your password."
                  : "Good to see you again."}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {registering
                ? "Create your account and find your place in the celebration."
                : forgotMode
                  ? "Enter your email address and we’ll send you a secure link to choose a new password."
                  : "Sign in to pick up where you left off."}
            </p>
          </div>

          {registering && (
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/60 p-1">
            <Button
              type="button"
              variant="ghost"
              className={`h-10 rounded-sm transition-all duration-200 ${
                role === "consumer"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/95 hover:text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
              }`}
              onClick={() => setRole("consumer")}
              aria-pressed={role === "consumer"}
            >
              I’m planning an event
            </Button>
            <Button
              type="button"
              variant="ghost"
              className={`h-10 rounded-sm transition-all duration-200 ${
                role === "vendor"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/95 hover:text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground"
              }`}
              onClick={() => setRole("vendor")}
              aria-pressed={role === "vendor"}
            >
              I’m a vendor
            </Button>
            </div>
          )}

          <form className="space-y-4" onSubmit={submitForm}>
            {registering && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="fullName">{role === "vendor" ? "Owner name" : "Full name"}</Label>
                  <Input id="fullName" name="fullName" autoComplete="name" placeholder="Your name" required />
                </div>
                {role === "vendor" && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="businessName">Business name</Label>
                      <Input id="businessName" name="businessName" autoComplete="organization" placeholder="Your studio or business" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="gstin">
                        GSTIN <span className="font-normal text-muted-foreground">(optional)</span>
                      </Label>
                      <Input id="gstin" name="gstin" placeholder="e.g. 27ABCDE1234F1Z5" maxLength={15} className="uppercase" />
                      <p className="text-xs text-muted-foreground">
                        Only vendors registering with a valid GST number receive the Verified badge.
                      </p>
                    </div>
                  </>
                )}
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
            </div>
            {registering && role === "vendor" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone number</Label>
                  <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+91 98765 43210" required />
                </div>
                <div className="space-y-2">
                  <Label>Service category</Label>
                  <Select value={serviceCategory} onValueChange={setServiceCategory}>
                    <SelectTrigger aria-label="Service category" className="h-11"><SelectValue placeholder="Choose a category" /></SelectTrigger>
                    <SelectContent>
                      {vendorCategories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            {!forgotMode && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="password">Password</Label>
                {!registering && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setNotice("");
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={registering ? "new-password" : "current-password"}
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                  className="h-11 pr-11"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 size-9 -translate-y-1/2"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </Button>
              </div>
            </div>
            )}
            {registering && (
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" placeholder="Enter your password again" minLength={8} required />
              </div>
            )}
            {notice && <p role="status" className="border border-border bg-muted px-3 py-2.5 text-sm text-muted-foreground">{notice}</p>}
            <Button type="submit" disabled={submitting} className="mt-2 h-12 w-full">
              {submitting
                ? "Please wait..."
                : registering
                  ? "Create account"
                  : forgotMode
                    ? "Send reset link"
                    : "Sign in"}
              <ArrowRight className="size-4" />
            </Button>
            {!registering && forgotMode && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setForgotMode(false);
                  setNotice("");
                }}
              >
                <ArrowLeft className="size-4" /> Back to sign in
              </Button>
            )}
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase tracking-wider text-muted-foreground">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            className="h-11 w-full gap-2.5 bg-card"
            onClick={() => void handleGoogleAuth()}
          >
            <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            {registering && role === "vendor" ? "Continue with Google as vendor" : "Continue with Google"}
          </Button>
          {registering && role === "vendor" && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              After Google sign-in, you’ll complete your vendor business details on the next step.
            </p>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {registering ? "Already have an account?" : "New to BookMyVendor?"}{" "}
            <Link to={registering ? "/login" : role === "vendor" ? "/join/vendor" : "/join"} className="font-semibold text-primary hover:underline">
              {registering ? "Log in" : "Create an account"}
            </Link>
          </p>
          {registering && role === "vendor" && (
            <Link to="/vendor/dashboard" className="mt-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-primary hover:underline">
              Explore the vendor studio preview <ArrowRight className="size-4" />
            </Link>
          )}
          <p className="mt-8 text-center text-xs leading-5 text-muted-foreground">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
        </div>
      </section>
    </main>
  );
}
