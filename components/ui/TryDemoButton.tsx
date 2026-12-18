"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { DEMO_DISPLAY_NAME, seedDemoAccount } from "@/lib/demo-account";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

type TryDemoButtonProps = {
  /** Where to land once the guest account is ready. */
  next?: string;
  className: string;
  /** Classes for the error message under the button. */
  errorClassName?: string;
};

/** Supabase's messages, reworded for people. */
function friendlyDemoError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("anonymous sign-ins are disabled")) {
    return "The demo isn't available right now. Please create an account instead.";
  }
  if (lower.includes("rate limit")) return "Lots of demo visitors right now. Wait a minute and try again.";
  if (lower.includes("failed to fetch")) {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  return "Couldn't start the demo. Please try again.";
}

/**
 * "Try the demo": signs the visitor into a fresh guest account (Supabase
 * anonymous sign-in) that comes pre-filled with ratings, a watchlist and
 * preferences, then opens `next`. Renders nothing for signed-in users.
 */
export function TryDemoButton({ next = "/for-you", className, errorClassName }: TryDemoButtonProps) {
  const router = useRouter();
  const { status } = useAuth();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stay visible mid-setup: the guest is signed in before the button's work is done.
  if (status === "signed-in" && !starting && !error) return null;

  async function start() {
    if (starting) return;
    setStarting(true);
    setError(null);
    const supabase = getSupabaseBrowser();
    try {
      const { data, error: signInError } = await supabase.auth.signInAnonymously({
        options: { data: { display_name: DEMO_DISPLAY_NAME } },
      });
      if (signInError) throw signInError;
      if (!data.user) throw new Error("No guest user came back.");
      try {
        await seedDemoAccount(supabase, data.user.id, new Date());
      } catch (seedError) {
        // Don't leave the visitor in an empty guest account.
        await supabase.auth.signOut();
        throw seedError;
      }
      router.push(next);
      router.refresh();
    } catch (caught) {
      setError(friendlyDemoError(caught instanceof Error ? caught.message : ""));
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={start} disabled={starting} aria-busy={starting} className={className}>
        {starting ? "Setting up the demo…" : "Try the demo"}
        {starting ? null : <span className="sr-only"> (no account needed)</span>}
      </button>
      {error ? (
        <p role="alert" className={errorClassName ?? "text-sm text-danger"}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
