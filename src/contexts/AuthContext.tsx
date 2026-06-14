import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAdmin: boolean | null;
  isLoading: boolean;
  /** Send a one-time sign-in link. `redirectTo` defaults to the user account page. */
  signInWithMagicLink: (email: string, redirectTo?: string) => Promise<{ error: Error | null }>;
  /** Start the Google OAuth flow. `redirectTo` defaults to the user account page. */
  signInWithGoogle: (redirectTo?: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Tracks the access_token we last verified against check-admin so we don't
  // re-check on TOKEN_REFRESHED for the same user.
  const lastCheckedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    // Subscribe FIRST (synchronous handler only) to avoid Supabase deadlock.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    // THEN seed initial session.
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsLoading(false);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Admin check: re-runs only when the access_token actually changes.
  useEffect(() => {
    if (!session) {
      setIsAdmin(false);
      lastCheckedTokenRef.current = null;
      return;
    }

    const token = session.access_token;
    if (token === lastCheckedTokenRef.current) {
      return;
    }

    let ignore = false;
    setIsAdmin(null);

    supabase.functions
      .invoke("check-admin", { method: "POST" })
      .then(({ data, error }) => {
        if (ignore) return;
        if (error) {
          console.error("check-admin invoke error:", error);
          setIsAdmin(false);
          return;
        }
        lastCheckedTokenRef.current = token;
        setIsAdmin(Boolean(data?.isAdmin));
      })
      .catch((err) => {
        if (ignore) return;
        console.error("check-admin unexpected error:", err);
        setIsAdmin(false);
      });

    return () => {
      ignore = true;
    };
  }, [session?.access_token]);

  const signInWithMagicLink: AuthContextValue["signInWithMagicLink"] = async (email, redirectTo) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectTo ?? `${window.location.origin}/account`,
      },
    });
    return { error: error ?? null };
  };

  const signInWithGoogle: AuthContextValue["signInWithGoogle"] = async (redirectTo) => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectTo ?? `${window.location.origin}/account`,
      },
    });
    return { error: error ?? null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAdmin,
        isLoading,
        signInWithMagicLink,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
