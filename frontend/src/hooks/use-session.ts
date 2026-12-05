import { useEffect, useLayoutEffect, useState } from "react";
import { getSession, signOut, type AuthUser } from "@/lib/api";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const SESSION_CACHE_KEY = "bmv_cached_user";
let cachedUser: AuthUser | null | undefined = undefined;
let inflightSession: Promise<AuthUser | null> | null = null;
const listeners = new Set<(user: AuthUser | null) => void>();

export function readStoredSessionUser(): AuthUser | null | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw || raw === "null") return undefined;
    const parsed = JSON.parse(raw) as AuthUser | null;
    return parsed?.id ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function writeStoredSessionUser(user: AuthUser | null) {
  cachedUser = user;
  if (typeof window !== "undefined") {
    try {
      if (user) {
        window.localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(SESSION_CACHE_KEY);
      }
      window.sessionStorage.removeItem(SESSION_CACHE_KEY);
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
        writeStoredSessionUser(resolved);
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

  useIsomorphicLayoutEffect(() => {
    let active = true;
    const listener = (nextUser: AuthUser | null) => {
      if (active) setUserState(nextUser);
    };
    listeners.add(listener);

    const stored = cachedUser ?? readStoredSessionUser();
    if (stored) {
      cachedUser = stored;
      setUserState(stored);
      setLoading(false);
    }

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
    writeStoredSessionUser(resolved);
  }

  async function logout() {
    try {
      await signOut();
    } finally {
      writeStoredSessionUser(null);
    }
  }

  return { user, loading, logout, setUser };
}
