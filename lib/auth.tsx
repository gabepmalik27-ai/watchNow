"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

export type AuthStatus = "loading" | "signed-in" | "signed-out";

export type AuthUser = {
  id: string;
  email: string | null;
};

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  /** From public.profiles; null until loaded or when signed out. */
  displayName: string | null;
  /** Settings → "Movies you've already seen": true = hide them on Home and in Search browsing. */
  hideSeen: boolean;
  /** "Not now" on the preferences prompt; false until the profile loads. */
  preferencesPromptDismissed: boolean;
  /** True once the signed-in user's profile row has loaded. */
  profileLoaded: boolean;
  /**
   * Saves profile fields for the signed-in user (RLS: their own row). Applied
   * right away; rolled back if the save fails. Resolves false on failure.
   */
  updateProfile: (changes: ProfileChanges) => Promise<boolean>;
  signOut: () => Promise<void>;
};

export type ProfileChanges = { displayName?: string; hideSeen?: boolean; preferencesPromptDismissed?: boolean };

type LoadedProfile = { userId: string; displayName: string; hideSeen: boolean; preferencesPromptDismissed: boolean };

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Client-side view of the Supabase session. Kept out of the root layout's
 * server render on purpose: reading cookies there would make every page
 * dynamic. middleware.ts refreshes the session and gates protected routes;
 * this context only drives UI (header, greeting) and tells UserStateProvider
 * whose rows to load. RLS, not this context, is what protects the data.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<LoadedProfile | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    // Fires INITIAL_SESSION immediately, then on every sign-in, sign-out and
    // token refresh, including ones made in other tabs.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      setUser((current) => {
        if (!next) return null;
        if (current && current.id === next.id && current.email === (next.email ?? null)) {
          return current;
        }
        return { id: next.id, email: next.email ?? null };
      });
      setStatus(next ? "signed-in" : "signed-out");
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = user?.id ?? null;
  const email = user?.email ?? null;

  // Supabase calls must not run inside the onAuthStateChange callback, so the
  // profile is loaded here, keyed on the user id.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getSupabaseBrowser()
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        // Same fallback the signup trigger uses, in case the read fails.
        const fallback = email?.split("@")[0] || "WatchNow member";
        // select("*") so a database without migrations 0008/0009 still loads (missing columns = defaults).
        setProfile({
          userId,
          displayName: data?.display_name ?? fallback,
          hideSeen: data?.hide_seen ?? false,
          preferencesPromptDismissed: data?.preferences_prompt_dismissed ?? false,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [userId, email]);

  const signOut = useCallback(async () => {
    await getSupabaseBrowser().auth.signOut();
    router.push("/");
    router.refresh();
  }, [router]);

  const updateProfile = useCallback(
    async (changes: ProfileChanges) => {
      if (!userId || !profile || profile.userId !== userId) return false;
      const previous = profile;
      setProfile({
        ...previous,
        displayName: changes.displayName ?? previous.displayName,
        hideSeen: changes.hideSeen ?? previous.hideSeen,
        preferencesPromptDismissed: changes.preferencesPromptDismissed ?? previous.preferencesPromptDismissed,
      });
      const update: { display_name?: string; hide_seen?: boolean; preferences_prompt_dismissed?: boolean } = {};
      if (changes.displayName !== undefined) update.display_name = changes.displayName;
      if (changes.hideSeen !== undefined) update.hide_seen = changes.hideSeen;
      if (changes.preferencesPromptDismissed !== undefined) {
        update.preferences_prompt_dismissed = changes.preferencesPromptDismissed;
      }
      const { error } = await getSupabaseBrowser().from("profiles").update(update).eq("id", userId);
      if (error) {
        setProfile((current) => (current?.userId === previous.userId ? previous : current));
        return false;
      }
      return true;
    },
    [userId, profile],
  );

  // Ignore a profile that belongs to a previous user.
  const own = profile && profile.userId === userId ? profile : null;
  const displayName = own?.displayName ?? null;
  const hideSeen = own?.hideSeen ?? false;
  const preferencesPromptDismissed = own?.preferencesPromptDismissed ?? false;
  const profileLoaded = own !== null;

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      displayName,
      hideSeen,
      preferencesPromptDismissed,
      profileLoaded,
      updateProfile,
      signOut,
    }),
    [status, user, displayName, hideSeen, preferencesPromptDismissed, profileLoaded, updateProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
