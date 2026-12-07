const rawApiBaseUrl = import.meta.env["VITE_API_BASE_URL"] as string | undefined;
export const API_BASE_URL =
  rawApiBaseUrl !== undefined
    ? rawApiBaseUrl.replace(/\/+$/, "")
    : import.meta.env.DEV
      ? "http://localhost:5000"
      : "";

export type ApiSuccessEnvelope<T> = {
  success: true;
  message: string;
  data: T;
};

export type ApiErrorEnvelope = {
  success?: false;
  message?: string;
  error?: string;
  code?: string;
  details?: unknown;
};

export class ApiClientError extends Error {
  status: number;
  code?: string | undefined;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function rawApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = path.startsWith("http")
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init.headers);

  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  const payload = (await parseJsonSafely(response)) as ApiErrorEnvelope | null;

  if (!response.ok) {
    const message =
      payload?.message ||
      payload?.error ||
      response.statusText ||
      `Request failed with status ${response.status}`;
    throw new ApiClientError(message, response.status, payload?.code, payload?.details);
  }

  return payload as T;
}

export async function apiV1<T>(path: string, init: RequestInit = {}): Promise<T> {
  const normalized = path.startsWith("/api/v1")
    ? path
    : `/api/v1${path.startsWith("/") ? path : `/${path}`}`;
  const envelope = await rawApiFetch<ApiSuccessEnvelope<T>>(normalized, init);
  return envelope.data;
}
