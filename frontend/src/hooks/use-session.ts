import { useEffect, useState } from "react";
import { getSession, signOut, type AuthUser } from "@/lib/api";

const SESSION_CACHE_KEY = "bmv_cached_user";
let cachedUser: AuthUser | null | undefined = readStoredUser();
let inflightSession: Promise<AuthUser | null> | null = null;
const listeners = new Set<(user: AuthUser | null) => void>();

function readStoredUser(): AuthUser | null | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (raw === null) return undefined;
    return JSON.parse(raw) as AuthUser | null;
  } catch {
    return undefined;
  }
}

function writeStoredUser(user: AuthUser | null) {
  cachedUser = user;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
  listeners.forEach((listener) => listener(user));
}

export function refreshSession(): Promise<AuthUser | null> {
  inflightSession = null;
  return fetchCachedSession();
}

function fetchCachedSession(): Promise<AuthUser | null> {
  if (!inflightSession) {
    inflightSession = getSession()
      .then((session) => {
        const resolved = session?.user ?? null;
        writeStoredUser(resolved);
        return resolved;
      })
      .finally(() => {
        inflightSession = null;
      });
  }
  return inflightSession;
}

export function useSession() {
  const [user, setUserState] = useState<AuthUser | null>(() => cachedUser ?? null);
  const [loading, setLoading] = useState(() => cachedUser === undefined);

  useEffect(() => {
    let active = true;
    const listener = (nextUser: AuthUser | null) => {
      if (active) setUserState(nextUser);
    };
    listeners.add(listener);

    void fetchCachedSession()
      .then((resolvedUser) => {
        if (active) setUserState(resolvedUser);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  function setUser(next: AuthUser | null | ((prev: AuthUser | null) => AuthUser | null)) {
    const resolved = typeof next === "function" ? next(cachedUser ?? null) : next;
    writeStoredUser(resolved);
  }

  async function logout() {
    try {
      await signOut();
    } finally {
      writeStoredUser(null);
    }
  }

  return { user, loading, logout, setUser };
}
