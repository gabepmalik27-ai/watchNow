"use client";

import { useEffect, useState } from "react";
import { MovieRow } from "@/components/movie/MovieRow";
import { MovieRowSkeleton } from "@/components/movie/MovieRowSkeleton";
import { RecommendationCard } from "@/components/movie/RecommendationCard";
import { PersonalizePrompt } from "@/components/ui/PersonalizePrompt";
import { PreferencesPrompt } from "@/components/ui/PreferencesPrompt";
import { useAuth } from "@/lib/auth";
import { stillRecommendable } from "@/lib/user-movie-rules";
import { useUserState } from "@/lib/user-state";
import type { ForYouResponse } from "@/lib/recommender";
import { useEndlessRecommendations } from "@/lib/use-endless";

export type HomeRecommendationsState =
  | { status: "signed-out" }
  | { status: "loading" }
  | { status: "ready"; data: ForYouResponse }
  | { status: "error" };

/**
 * The signed-in user's For You list for Home, fetched once on the client
 * (Home itself stays static/ISR). The hero slideshow and the "Recommended for
 * you" row both read it, so the page makes a single /api/recommend call.
 */
export function useHomeRecommendations(): HomeRecommendationsState {
  const { status, user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<HomeRecommendationsState>({ status: "loading" });

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setState({ status: "loading" });
    fetch("/api/recommend")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as ForYouResponse;
      })
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (status === "signed-out") return { status: "signed-out" };
  // Auth still resolving counts as loading.
  if (status !== "signed-in") return { status: "loading" };
  return state;
}

/** "Recommended for you" at the top of Home, for signed-in users only. */
export function HomeRecommendedRow({ state }: { state: HomeRecommendationsState }) {
  if (state.status === "signed-out") return null;
  if (state.status === "loading") return <MovieRowSkeleton />;
  // The rest of Home still works; a failed or empty row just stays hidden.
  if (state.status === "error") return null;
  return <ReadyRow data={state.data} />;
}

function ReadyRow({ data }: { data: ForYouResponse }) {
  const { getUserMovie } = useUserState();
  // Keeps going as it's scrolled: /api/recommend?page=1, 2, …
  const { items, ...endless } = useEndlessRecommendations(data);
  // Drop anything rated, watched or watchlisted since the list was scored, right away.
  const results = items.filter(({ movie }) => stillRecommendable(getUserMovie(movie.id)));
  if (results.length === 0) return null;

  const reasons = new Map(results.map((r) => [r.movie.id, r.reason]));
  return (
    <div className="flex flex-col gap-4">
      <PersonalizePrompt ratedCount={data.ratedCount} />
      <PreferencesPrompt hasPreferences={data.preferences !== null} />
      <MovieRow
        title="Recommended for you"
        movies={results.map((r) => r.movie)}
        renderItem={(movie) => <RecommendationCard movie={movie} reason={reasons.get(movie.id) ?? ""} />}
        endless={endless}
      />
    </div>
  );
}
