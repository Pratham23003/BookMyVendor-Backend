import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiClientError } from "@/lib/api-client";
import { authApi, type SignInInput, type SignUpInput } from "@/lib/auth-api";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

export function useAuth() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        return await authApi.getMe();
      } catch (error) {
        if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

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
