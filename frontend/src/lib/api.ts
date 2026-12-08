const rawApiBase = import.meta.env["VITE_API_BASE_URL"] as string | undefined;
export const API_BASE =
  rawApiBase !== undefined
    ? rawApiBase.replace(/\/+$/, "")
    : import.meta.env.DEV
      ? "http://localhost:5000"
      : "";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  role?: string;
};

export type SessionPayload = {
  user: AuthUser;
  session: { id: string; expiresAt: string };
} | null;

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const msg =
      (parsed?.["message"] as string | undefined) ||
      (parsed?.["error"] as string | undefined) ||
      `Request failed (${response.status})`;
    throw new Error(msg);
  }

  return parsed as T;
}

export async function getSession(): Promise<SessionPayload> {
  try {
    const me = await apiFetch<{
      data?: {
        user?: AuthUser & { roles?: string[]; role?: string; vendorProfile?: unknown };
        session?: { id: string; expiresAt: string };
        roles?: string[];
        role?: string;
        vendorProfile?: unknown;
      };
      user?: AuthUser & { roles?: string[]; role?: string; vendorProfile?: unknown };
      session?: { id: string; expiresAt: string };
      roles?: string[];
      role?: string;
      vendorProfile?: unknown;
    }>("/api/v1/auth/me");
    const meUser = me?.data?.user ?? me?.user;
    if (!meUser) return null;
    const roles = [
      ...(Array.isArray(meUser.roles) ? meUser.roles : []),
      ...(Array.isArray(me?.data?.roles) ? me.data.roles : []),
      ...(Array.isArray(me?.roles) ? me.roles : []),
    ].map((r) => String(r).toUpperCase());
    const rawRole = String(meUser.role ?? me?.data?.role ?? me?.role ?? "").toUpperCase();
    const hasVendorProfile = Boolean(
      meUser.vendorProfile ?? me?.data?.vendorProfile ?? me?.vendorProfile,
    );
    const resolvedRole =
      rawRole === "VENDOR" || roles.includes("VENDOR") || hasVendorProfile
        ? "VENDOR"
        : rawRole === "ADMIN" || roles.includes("ADMIN")
          ? "ADMIN"
          : "CONSUMER";
    return {
      user: {
        id: meUser.id,
        name: meUser.name,
        email: meUser.email,
        image: meUser.image ?? null,
        role: resolvedRole,
      },
      session: me?.data?.session ?? me?.session ?? { id: "", expiresAt: "" },
    };
  } catch {
    return null;
  }
}

export async function signInEmail(payload: { email: string; password: string }) {
  return apiFetch<{ user: AuthUser }>("/api/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function signUpEmail(payload: {
  name: string;
  email: string;
  password: string;
}) {
  const callbackURL =
    typeof window !== "undefined"
      ? `${window.location.origin}/email-verified`
      : "http://localhost:8080/email-verified";
  return apiFetch<{ user: AuthUser }>("/api/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ ...payload, callbackURL }),
  });
}

export async function signInGoogle(callbackPath = "/") {
  const normalized = callbackPath.startsWith("/") ? callbackPath : `/${callbackPath}`;
  const callbackURL =
    typeof window !== "undefined"
      ? `${window.location.origin}${normalized}`
      : `http://localhost:8080${normalized}`;
  const data = await apiFetch<{ url?: string; redirect?: boolean }>(
    "/api/auth/sign-in/social",
    {
      method: "POST",
      body: JSON.stringify({ provider: "google", callbackURL }),
    },
  );
  if (data?.url && typeof window !== "undefined") {
    window.location.href = data.url;
  }
  return data;
}

export async function signOut() {
  return apiFetch("/api/auth/sign-out", { method: "POST" });
}

export async function requestPasswordReset(email: string) {
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}/reset-password`
      : "http://localhost:8080/reset-password";
  return apiFetch<{ status?: boolean; message?: string }>("/api/auth/request-password-reset", {
    method: "POST",
    body: JSON.stringify({ email: email.trim(), redirectTo }),
  });
}

export async function resetPasswordWithToken(input: { token: string; newPassword: string }) {
  return apiFetch<{ status?: boolean }>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token: input.token, newPassword: input.newPassword }),
  });
}

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function isValidGstin(value: string): boolean {
  return GSTIN_PATTERN.test(value.trim().toUpperCase());
}

export async function onboardVendor(payload: {
  businessName: string;
  description?: string;
  contactEmail?: string;
  phoneNumber?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  gstin?: string;
}) {
  const safeBusinessName = payload.businessName.trim() || "Event Studio";
  const city = payload.city?.trim() || "Mumbai";
  const defaultDesc = `Professional event and celebration services by ${safeBusinessName}`;
  const description =
    payload.description && payload.description.trim().length >= 20
      ? payload.description.trim()
      : defaultDesc.length >= 20
        ? defaultDesc
        : `${defaultDesc} on BookMyVendor`;
  const rawPhone = (payload.phoneNumber ?? "").replace(/[^+0-9\s()-]/g, "").trim();
  const phoneNumber = rawPhone.length >= 7 ? rawPhone : "9999999999";
  const addressLine =
    payload.addressLine && payload.addressLine.trim().length >= 5
      ? payload.addressLine.trim()
      : `${city} Main Street`;
  const normalizedGstin = payload.gstin?.trim().toUpperCase();

  return apiFetch("/api/v1/vendors/onboard", {
    method: "POST",
    body: JSON.stringify({
      businessName: safeBusinessName,
      description,
      contactEmail: payload.contactEmail?.trim() || "vendor@bookmyvendor.local",
      phoneNumber,
      addressLine,
      city,
      state: payload.state?.trim() || "Maharashtra",
      postalCode: payload.postalCode?.trim() || "400001",
      country: payload.country?.trim() || "India",
      ...(normalizedGstin ? { gstin: normalizedGstin } : {}),
    }),
  });
}

export async function fetchPublicVendors(params: {
  q?: string;
  location?: string;
  minRating?: number;
  maxPrice?: number;
}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set("q", params.q);
  if (params.location) qs.set("city", params.location);
  if (params.minRating !== undefined) qs.set("minRating", String(params.minRating));
  if (params.maxPrice !== undefined && params.maxPrice < 200000) {
    qs.set("maxPrice", String(params.maxPrice * 100));
  }
  return apiFetch<{ data?: { vendors?: unknown[] } }>(`/api/v1/vendors?${qs.toString()}`);
}

export async function fetchVendorDashboard() {
  return apiFetch<{ data?: Record<string, unknown> }>("/api/v1/dashboards/vendor");
}
