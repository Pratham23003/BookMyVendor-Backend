import { useEffect, useState } from "react";
import { getSession, signOut, type AuthUser } from "@/lib/api";

export function useSession() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void getSession()
      .then((session) => {
        if (active) setUser(session?.user ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function logout() {
    try {
      await signOut();
    } finally {
      setUser(null);
    }
  }

  return { user, loading, logout, setUser };
}
