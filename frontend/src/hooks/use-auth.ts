import { useEffect, useLayoutEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { readStoredSessionUser, writeStoredSessionUser } from "@/hooks/use-session";
import { ApiClientError } from "@/lib/api-client";
import { authApi, type AuthMeResponse, type SignInInput, type SignUpInput } from "@/lib/auth-api";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

function readCachedMeFallback(): AuthMeResponse | undefined {
  const parsed = readStoredSessionUser();
  if (!parsed?.id) return undefined;
  const roles = parsed.role ? [String(parsed.role).toUpperCase()] : ["CONSUMER"];
  return {
    user: {
      id: parsed.id,
      name: parsed.name || "User",
      email: parsed.email || "",
      emailVerified: true,
      roles,
    },
    roles,
    session: null,
  };
}

export function useAuth() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        const res = await authApi.getMe();
        if (res?.user) {
          const roles = [
            ...(res.user.roles ?? []),
            ...(res.roles ?? []),
            ...(res.role ? [res.role] : []),
          ].map((r) => String(r).toUpperCase());
          writeStoredSessionUser({
            id: res.user.id,
            name: res.user.name,
            email: res.user.email,
            role: roles.includes("VENDOR") ? "VENDOR" : roles.includes("ADMIN") ? "ADMIN" : "CONSUMER",
          });
        } else {
          writeStoredSessionUser(null);
        }
        return res;
      } catch (error) {
        if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
          writeStoredSessionUser(null);
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  useIsomorphicLayoutEffect(() => {
    if (!queryClient.getQueryData(AUTH_QUERY_KEY)) {
      const cached = readCachedMeFallback();
      if (cached) {
        queryClient.setQueryData(AUTH_QUERY_KEY, cached);
      }
    }
  }, [queryClient]);

  const signInMutation = useMutation({
    mutationFn: (input: SignInInput) => authApi.signInEmail(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    },
  });

  const signUpMutation = useMutation({
    mutationFn: (input: SignUpInput) => authApi.signUpEmail(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    },
  });

  const signOutMutation = useMutation({
    mutationFn: () => authApi.signOut(),
    onSuccess: () => {
      writeStoredSessionUser(null);
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
    },
  });

  const rawUser = meQuery.data?.user ?? null;
  const resolvedRoles = (() => {
    const fromUser = rawUser?.roles ?? [];
    const fromTop = meQuery.data?.roles ?? [];
    const fromSingle = meQuery.data?.role ? [meQuery.data.role] : [];
    const fromVendorProfile = meQuery.data?.vendorProfile ? ["VENDOR"] : [];
    const combined = [...fromUser, ...fromTop, ...fromSingle, ...fromVendorProfile]
      .filter(Boolean)
      .map((r) => String(r).toUpperCase());
    return combined.length > 0 ? Array.from(new Set(combined)) : undefined;
  })();

  const user = rawUser
    ? { ...rawUser, ...(resolvedRoles ? { roles: resolvedRoles } : {}) }
    : null;

  return {
    user,
    session: meQuery.data?.session ?? null,
    isLoading: meQuery.isLoading,
    isAuthenticated: Boolean(meQuery.data?.user),
    signIn: signInMutation.mutateAsync,
    signUp: signUpMutation.mutateAsync,
    signOut: signOutMutation.mutateAsync,
    isSigningIn: signInMutation.isPending,
    isSigningUp: signUpMutation.isPending,
    isSigningOut: signOutMutation.isPending,
  };
}
