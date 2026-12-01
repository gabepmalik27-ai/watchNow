"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/cx";

type PreferencesPromptProps = {
  /** The user has stated at least one preference (RecommendationResponse.preferences !== null). */
  hasPreferences: boolean;
  /** On For You: switch to the Preferences tab instead of following a link. */
  onOpen?: () => void;
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";
const PRIMARY =
  "inline-flex min-h-11 w-fit shrink-0 items-center rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue";

/** Where the Preferences tab lives; For You reads ?tab=. */
export const PREFERENCES_HREF = "/for-you?tab=preferences";

/**
 * Invites a signed-in user who hasn't stated any preferences to set them,
 * and says what they're for. Hidden for good by "Not now" (saved on the
 * profile, migration 0009) or once any preference is saved.
 */
export function PreferencesPrompt({ hasPreferences, onOpen }: PreferencesPromptProps) {
  const { status, profileLoaded, preferencesPromptDismissed, updateProfile } = useAuth();
  /** Set by "Not now" so this visit shows a short confirmation in the card's place. */
  const [justDismissed, setJustDismissed] = useState(false);
  const confirmRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (justDismissed) confirmRef.current?.focus();
  }, [justDismissed]);

  if (status !== "signed-in" || !profileLoaded || hasPreferences) return null;

  if (justDismissed) {
    return (
      <p ref={confirmRef} tabIndex={-1} role="status" className="text-sm text-muted focus-visible:outline-none">
        Okay, we won&rsquo;t ask again. You can set preferences any time in For You &rarr; Preferences.
      </p>
    );
  }
  if (preferencesPromptDismissed) return null;

  function dismiss() {
    setJustDismissed(true);
    void updateProfile({ preferencesPromptDismissed: true }).then((ok) => {
      // The save failed and was rolled back: bring the card back.
      if (!ok) setJustDismissed(false);
    });
  }

  return (
    <section
      aria-labelledby="preferences-prompt-heading"
      className="flex flex-col gap-4 rounded-2xl border border-border bg-panel px-6 py-4 tablet:flex-row tablet:items-center tablet:justify-between"
    >
      <div className="flex flex-col gap-1">
        <h2 id="preferences-prompt-heading" className="font-semibold text-text">
          Tell us what you like
        </h2>
        <p className="max-w-2xl text-sm text-muted">
          Pick genres, kinds of movies, directors and actors you enjoy (or would rather skip). It takes about a
          minute and helps most while you&rsquo;ve rated only a few movies; as you rate more, your ratings take over.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onOpen ? (
          <button type="button" onClick={onOpen} className={cx(PRIMARY, FOCUS_RING)}>
            Set preferences
          </button>
        ) : (
          <Link href={PREFERENCES_HREF} className={cx(PRIMARY, FOCUS_RING)}>
            Set preferences
          </Link>
        )}
        <button
          type="button"
          onClick={dismiss}
          className={cx(
            "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-soft-blue hover:underline",
            FOCUS_RING,
          )}
        >
          Not now
        </button>
      </div>
    </section>
  );
}
