"use client";

import { useEffect, useRef } from "react";
import { MovieCard } from "@/components/movie/MovieCard";
import { useAuth } from "@/lib/auth";
import { useUserState } from "@/lib/user-state";
import type { CatalogMovie } from "@/types/movie";

type RecommendationCardProps = {
  movie: CatalogMovie;
  /** One-line explanation from lib/recommender/explain.ts. */
  reason: string;
};

const TEXT_BUTTON =
  "inline-flex min-h-11 items-center rounded-full px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric";

/**
 * MovieCard plus the reason it was recommended and, for signed-in users, a
 * "Not for me" action. Dismissing swaps the card for a same-size panel with
 * Undo; the server leaves dismissed movies out of every later list, so the
 * panel only ever shows for a movie dismissed during this visit.
 */
export function RecommendationCard({ movie, reason }: RecommendationCardProps) {
  const { status } = useAuth();
  const { getUserMovie, toggleNotInterested } = useUserState();
  const dismissed = getUserMovie(movie.id)?.not_interested ?? false;
  const undoRef = useRef<HTMLButtonElement>(null);
  const dismissRef = useRef<HTMLButtonElement>(null);
  /** Set by a click here, so focus follows only the user's own action (not the initial render). */
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (dismissed ? undoRef : dismissRef).current?.focus();
  }, [dismissed]);

  function toggle() {
    moveFocus.current = true;
    toggleNotInterested(movie.id);
  }

  if (dismissed) {
    return (
      <div className="flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-panel p-4 text-center">
        <p className="text-sm font-semibold text-text">{movie.title} hidden</p>
        <p className="text-xs text-muted">We won&rsquo;t suggest it again.</p>
        <button
          ref={undoRef}
          type="button"
          onClick={toggle}
          className={`${TEXT_BUTTON} border border-border bg-raised px-4 text-text hover:border-soft-blue`}
        >
          Undo
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <MovieCard movie={movie} />
      {reason ? (
        <p className="line-clamp-2 px-1 text-xs font-medium text-soft-blue" title={reason}>
          {reason}
        </p>
      ) : null}
      {status === "signed-in" ? (
        <button
          ref={dismissRef}
          type="button"
          onClick={toggle}
          aria-label={`Not for me: hide ${movie.title} from recommendations`}
          className={`${TEXT_BUTTON} w-fit text-muted hover:text-text`}
        >
          Not for me
        </button>
      ) : null}
    </div>
  );
}
