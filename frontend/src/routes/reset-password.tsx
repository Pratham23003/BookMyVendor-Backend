import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, Eye, EyeOff, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/marketplace/shared";
import { requestPasswordReset, resetPasswordWithToken } from "@/lib/api";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset Password | BookMyVendor" },
      { name: "description", content: "Reset your BookMyVendor account password." },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requestEmail, setRequestEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [resetDone, setResetDone] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(3);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token"));
    setErrorCode(params.get("error"));
  }, []);

  useEffect(() => {
    if (!resetDone) return;
    if (secondsLeft <= 0) {
      void navigate({ to: "/login" });
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resetDone, secondsLeft, navigate]);

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    if (newPassword.length < 8) {
      setNotice("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice("Passwords do not match. Please check and try again.");
      return;
    }
    setSubmitting(true);
    setNotice("");
    try {
      await resetPasswordWithToken({ token, newPassword });
      toast.success("Password updated successfully! Please sign in.", { duration: 3500 });
      setResetDone(true);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not reset password. The link may have expired.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = requestEmail.trim();
    if (!email) return;
    setSubmitting(true);
    setNotice("");
    try {
      const res = await requestPasswordReset(email);
      const msg =
        res?.message || "If an account exists for that email, a password reset link has been sent.";
      toast.success(msg, { duration: 4000 });
      setNotice(msg);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not send password reset link.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md border border-border bg-card p-8 shadow-marketplace">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        {resetDone ? (
          <div className="text-center">
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-full bg-olive/15 text-olive">
              <BadgeCheck className="size-8" />
            </span>
            <h1 className="mt-5 font-serif text-3xl font-medium">Password Reset!</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Your password has been updated. Redirecting you to login in{" "}
              <strong className="text-foreground">{secondsLeft}</strong>{" "}
              {secondsLeft === 1 ? "second" : "seconds"}...
            </p>
            <Button className="mt-6 w-full" asChild>
              <Link to="/login">
                Continue to Login <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        ) : token && !errorCode ? (
          <>
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.13em] text-primary">Account recovery</p>
              <h1 className="mt-2 font-serif text-3xl font-medium">Set a new password</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Choose a strong password of at least 8 characters.
              </p>
            </div>
            <form className="mt-6 space-y-4" onSubmit={(e) => void handleResetSubmit(e)}>
              <div className="space-y-2">
                <Label htmlFor="rp-new">New password</Label>
                <div className="relative">
                  <Input
                    id="rp-new"
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 size-9 -translate-y-1/2"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rp-confirm">Confirm new password</Label>
                <Input
                  id="rp-confirm"
                  type="password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                />
              </div>
              {notice && (
                <p role="status" className="border border-border bg-muted px-3 py-2 text-xs text-destructive">
                  {notice}
                </p>
              )}
              <Button type="submit" disabled={submitting} className="h-11 w-full">
                {submitting ? "Updating password..." : "Reset password"} <ArrowRight className="size-4" />
              </Button>
            </form>
            <Button variant="ghost" className="mt-4 w-full" asChild>
              <Link to="/login">
                <ArrowLeft className="size-4" /> Back to Login
              </Link>
            </Button>
          </>
        ) : (
          <div className="text-center">
            {errorCode && (
              <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="size-7" />
              </span>
            )}
            <h1 className="mt-5 font-serif text-3xl font-medium">
              {errorCode ? "Reset link expired" : "Forgot your password?"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {errorCode
                ? "This password reset link is invalid or has expired. Request a fresh link below."
                : "Enter your account email and we will send you a password reset link."}
            </p>
            <form className="mt-6 space-y-3 text-left" onSubmit={(e) => void handleRequestReset(e)}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="email"
                  required
                  value={requestEmail}
                  onChange={(e) => setRequestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pl-9"
                />
              </div>
              <Button type="submit" disabled={submitting} className="h-11 w-full">
                {submitting ? "Sending..." : "Send reset link"} <ArrowRight className="size-4" />
              </Button>
            </form>
            {notice && (
              <p role="status" className="mt-4 border border-border bg-muted px-3 py-2 text-xs text-foreground">
                {notice}
              </p>
            )}
            <Button variant="outline" className="mt-5 w-full" asChild>
              <Link to="/login">
                <ArrowLeft className="size-4" /> Back to Login
              </Link>
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
