import { apiV1, rawApiFetch } from "@/lib/api-client";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  status?: string;
  roles?: string[];
};

export type AuthMeResponse = {
  user: AuthUser;
  roles?: string[];
  role?: string;
  vendorProfile?: unknown;
  session: {
    id: string;
    expiresAt: string;
  } | null;
};

export type SignInInput = {
  email: string;
  password: string;
};

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
};

export type OnboardVendorInput = {
  businessName: string;
  description: string;
  contactEmail: string;
  phoneNumber: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  websiteUrl?: string;
};

export const authApi = {
  getMe() {
    return apiV1<AuthMeResponse>("/auth/me");
  },

  signInEmail(input: SignInInput) {
    return rawApiFetch<{ user: AuthUser; token?: string }>("/api/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  signUpEmail(input: SignUpInput) {
    const callbackURL =
      typeof window !== "undefined" ? `${window.location.origin}/email-verified` : undefined;
    return rawApiFetch<{ user: AuthUser; token?: string }>("/api/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({
        ...input,
        ...(callbackURL ? { callbackURL } : {}),
      }),
    });
  },

  signOut() {
    return rawApiFetch<{ success?: boolean }>("/api/auth/sign-out", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },

  async signInWithGoogle(callbackURL?: string) {
    const target =
      callbackURL ||
      (typeof window !== "undefined" ? `${window.location.origin}/explore` : "/explore");
    const res = await rawApiFetch<{ url?: string; redirect?: boolean }>(
      "/api/auth/sign-in/social",
      {
        method: "POST",
        body: JSON.stringify({
          provider: "google",
          callbackURL: target,
        }),
      }
    );
    if (res.url && typeof window !== "undefined") {
      window.location.href = res.url;
    }
    return res;
  },

  onboardVendor(input: OnboardVendorInput) {
    return apiV1<{ vendor: Record<string, unknown> }>("/vendors/onboard", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
