import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, BadgeCheck, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandMark } from "@/components/marketplace/shared";
import { AUTH_QUERY_KEY } from "@/hooks/use-auth";
import { rawApiFetch } from "@/lib/api-client";

export const Route = createFileRoute("/email-verified")({
  head: () => ({
    meta: [
      { title: "Email Verified | BookMyVendor" },
      { name: "description", content: "Your email address has been verified on BookMyVendor." },
    ],
  }),
  component: EmailVerifiedPage,
});

function EmailVerifiedPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(4);
  const [resendEmail, setResendEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setErrorCode(err);
      return;
    }
    void queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
  }, [queryClient]);

  useEffect(() => {
    if (errorCode) return;
    if (secondsLeft <= 0) {
      void navigate({ to: "/login" });
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [errorCode, navigate, secondsLeft]);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = resendEmail.trim();
    if (!email) return;
    setResending(true);
    setResendNotice("");
    try {
      const callbackURL =
        typeof window !== "undefined" ? `${window.location.origin}/email-verified` : undefined;
      await rawApiFetch("/api/auth/send-verification-email", {
        method: "POST",
        body: JSON.stringify({
          email,
          ...(callbackURL ? { callbackURL } : {}),
        }),
      });
      setResendNotice("Verification email sent! Please check your inbox.");
    } catch (err) {
      setResendNotice(
        err instanceof Error ? err.message : "Could not resend verification email.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md border border-border bg-card p-8 text-center shadow-marketplace">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        {errorCode ? (
          <>
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-7" />
            </span>
            <h1 className="mt-5 font-serif text-3xl font-medium">Verification link expired</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              This verification link is invalid or has expired ({errorCode.replaceAll("_", " ")}).
              Enter your email below to request a new verification link.
            </p>
            <form className="mt-6 space-y-3 text-left" onSubmit={(e) => void handleResend(e)}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="pl-9"
                />
              </div>
              <Button type="submit" className="w-full" disabled={resending}>
                {resending ? "Sending..." : "Resend verification email"}
              </Button>
            </form>
            {resendNotice && (
              <p role="status" className="mt-4 border border-border bg-muted px-3 py-2 text-xs text-foreground">
                {resendNotice}
              </p>
            )}
            <Button variant="outline" className="mt-5 w-full" asChild>
              <Link to="/login">
                Back to Login <ArrowRight className="size-4" />
              </Link>
            </Button>
          </>
        ) : (
          <>
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-full bg-olive/15 text-olive">
              <BadgeCheck className="size-8" />
            </span>
            <h1 className="mt-5 font-serif text-3xl font-medium">Mail Verified!</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Your email address has been verified successfully. Redirecting you to the login page in{" "}
              <strong className="text-foreground">{secondsLeft}</strong>{" "}
              {secondsLeft === 1 ? "second" : "seconds"}...
            </p>
            <Button className="mt-6 w-full" asChild>
              <Link to="/login">
                Continue to Login <ArrowRight className="size-4" />
              </Link>
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
