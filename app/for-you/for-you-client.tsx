"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FeaturedPick } from "@/components/movie/FeaturedPick";
import { MovieDetailButton } from "@/components/movie/MovieDetailButton";
import { MovieRow } from "@/components/movie/MovieRow";
import { RecommendationCard } from "@/components/movie/RecommendationCard";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { PageContainer } from "@/components/layout/PageContainer";
import { DiagnosticsPanel } from "@/components/ui/DiagnosticsPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { PersonalizePrompt } from "@/components/ui/PersonalizePrompt";
import { PreferencesPrompt } from "@/components/ui/PreferencesPrompt";
import { RatingControl } from "@/components/ui/RatingControl";
import { StatCard, StatIcon } from "@/components/ui/StatCard";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { useAuth } from "@/lib/auth";
import { genresByWatchCount, topGenresByRating } from "@/lib/profile-stats";
import { RATING_MAX, formatAudienceRating, ratingTendency } from "@/lib/rating-scale";
import type { RecommendationResponse, RecommendedMovie } from "@/lib/recommender";
import { tasteSummary } from "@/lib/taste-summary";
import type { CatalogMovie } from "@/types/movie";
import { useEndlessRecommendations } from "@/lib/use-endless";
import { useMoviesByIds } from "@/lib/use-movies-by-ids";
import { isOnRewatchList, isOnWatchlist, stillRecommendable } from "@/lib/user-movie-rules";
import { useUserState } from "@/lib/user-state";
import { ForYouActivity } from "./for-you-activity";
import { ForYouCharts } from "./for-you-charts";
import { ForYouHeader } from "./for-you-header";
import { ForYouPreferences } from "./for-you-preferences";
import { ForYouStatistics } from "./for-you-statistics";

const TABS: TabItem[] = [
  { id: "overview", label: "Overview" },
  { id: "ratings", label: "My Ratings" },
  { id: "watchlist", label: "Watchlist" },
  { id: "rewatch", label: "Rewatch" },
  { id: "preferences", label: "Preferences" },
  { id: "statistics", label: "Statistics" },
  { id: "activity", label: "Activity" },
];

type ForYouClientProps = {
  /** Page 0, scored on the server by lib/recommendations.ts, best first. */
  recommendations: RecommendedMovie[];
  /** More pages follow (/api/recommend?page=1, …) as "More Picks" is scrolled. */
  hasMore: boolean;
  /** The user has saved at least one preference (hides the preferences prompt). */
  hasPreferences: boolean;
  /** ?tab= (e.g. the prompt's /for-you?tab=preferences link); unknown ids fall back to Overview. */
  initialTab: string | null;
  /** ?debug=1: the full response, for the diagnostics panel. */
  debug: RecommendationResponse | null;
};

export function ForYouClient({
  recommendations: firstPage,
  hasMore,
  hasPreferences,
  initialTab,
  debug,
}: ForYouClientProps) {
  const router = useRouter();
  const { displayName } = useAuth();
  const {
    userMovies,
    getUserMovie,
    toggleWatchlist,
    watchedCount,
    ratedCount,
    watchlistCount,
    averageRating,
    loaded,
  } = useUserState();
  const [activeTab, setActiveTab] = useState(
    TABS.some((tab) => tab.id === initialTab) ? (initialTab as string) : "overview",
  );
  // A link to another tab while For You is already open (e.g. Home's prompt, then back/forward).
  useEffect(() => {
    if (initialTab && TABS.some((tab) => tab.id === initialTab)) setActiveTab(initialTab);
  }, [initialTab]);
  const tabsRef = useRef<HTMLDivElement>(null);

  /** The preferences prompt's button: switch tabs and put focus on the Preferences tab. */
  function openPreferences() {
    setActiveTab("preferences");
    requestAnimationFrame(() => {
      const tab = tabsRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      tab?.focus();
      tab?.scrollIntoView({ block: "nearest" });
    });
  }
  const { items: recommendations, ...endless } = useEndlessRecommendations({ results: firstPage, hasMore });

  // Drop anything touched since the server scored the list, so a rating made
  // here takes the movie out of the row right away.
  const recommendedRow = recommendations.filter(({ movie }) => stillRecommendable(getUserMovie(movie.id)));
  const recommended = recommendations.map((r) => r.movie);
  const reasons = new Map(recommendations.map((r) => [r.movie.id, r.reason]));

  // "–" until the saved rows arrive, so a returning user never sees 0s flash.
  const displayWatched = loaded ? watchedCount : "–";
  const displayRated = loaded ? ratedCount : "–";
  const displayWatchlist = loaded ? watchlistCount : "–";
  const hasAvg = loaded && ratedCount > 0;
  const displayAvg = hasAvg ? `${averageRating.toFixed(1)}/10` : "–";

  // Most recent first: array order is oldest -> newest touched.
  const ratedUserMovies = userMovies.filter((um) => um.rating !== null).reverse();
  const { movies: ratedCatalog } = useMoviesByIds(
    ratedUserMovies.map((um) => um.movie_id),
    recommended,
  );
  const ratedById = new Map(ratedCatalog.map((movie) => [movie.id, movie]));
  const ratedMovies = ratedUserMovies.flatMap((userMovie) => {
    const movie = ratedById.get(userMovie.movie_id);
    return movie ? [{ userMovie, movie }] : [];
  });

  const { movies: watchlistMovies } = useMoviesByIds(
    userMovies.filter(isOnWatchlist).map((um) => um.movie_id),
    recommended,
  );
  const { movies: rewatchMovies } = useMoviesByIds(
    userMovies.filter(isOnRewatchList).map((um) => um.movie_id),
    recommended,
  );

  // Genres of everything the user has seen, for the header's one-line summary
  // (the same cached rows the charts use).
  const seenIds = userMovies.filter((um) => um.watched || um.rating !== null).map((um) => um.movie_id);
  const { movies: seenCatalog } = useMoviesByIds(seenIds, recommended);
  const genresById = new Map(seenCatalog.map((m) => [m.id, m.genres]));
  const summary = loaded
    ? tasteSummary({
        topRatedGenres: topGenresByRating(userMovies, genresById).map((g) => g.genre),
        mostWatchedGenres: genresByWatchCount(userMovies, genresById).map((g) => g.genre),
        ratedCount,
        averageRating,
      })
    : "Here\u2019s a look at your movie journey and what\u2019s next.";

  // Behind the greeting: the user's highest-rated movie with a backdrop, else their top pick.
  const favourite = [...ratedMovies]
    .sort((a, b) => (b.userMovie.rating ?? 0) - (a.userMovie.rating ?? 0))
    .find(({ movie }) => movie.backdrop_path)?.movie;
  const headerBackdrop = favourite ?? recommendedRow.find(({ movie }) => movie.backdrop_path)?.movie ?? null;

  // The featured slot skips dismissed movies; in the row they stay as an Undo panel.
  const topPick = recommendedRow.find(({ movie }) => !getUserMovie(movie.id)?.not_interested);
  const morePicks = recommendedRow.filter((r) => r !== topPick);

  return (
    <main className="pb-16 pt-8">
      <PageContainer className="flex flex-col gap-8">
        <ForYouHeader displayName={displayName} summary={summary} backdropMovie={headerBackdrop} />

        <div className="grid grid-cols-2 gap-4 tablet:grid-cols-4">
          <StatCard value={displayWatched} label="Watched" icon={<StatIcon name="watched" />} />
          <StatCard
            value={displayRated}
            label="Rated"
            icon={<StatIcon name="rated" />}
            action={loaded && ratedCount === 0 ? { href: "/rate", label: "Rate a movie →" } : undefined}
          />
          <StatCard
            value={displayAvg}
            label="Avg rating"
            icon={<StatIcon name="average" />}
            meter={hasAvg ? averageRating / RATING_MAX : undefined}
            sublabel={hasAvg ? ratingTendency(averageRating) : undefined}
          />
          <StatCard
            value={displayWatchlist}
            label="Watchlist"
            icon={<StatIcon name="watchlist" />}
            action={loaded && watchlistCount === 0 ? { href: "/", label: "Start a watchlist →" } : undefined}
          />
        </div>

        <div ref={tabsRef}>
          <Tabs tabs={TABS} activeId={activeTab} onChange={setActiveTab} />
        </div>

        {activeTab === "overview" ? (
          <div className="flex flex-col gap-10">
            {loaded ? <PersonalizePrompt ratedCount={ratedCount} /> : null}
            <PreferencesPrompt hasPreferences={hasPreferences} onOpen={openPreferences} />
            {debug ? (
              <DiagnosticsPanel
                diagnostics={debug.diagnostics}
                calibration={debug.calibration}
                profile={debug.profile}
                preferences={debug.preferences}
              />
            ) : null}
            {topPick ? (
              <>
                <FeaturedPick movie={topPick.movie} reason={topPick.reason} eyebrow="Your #1 pick" />
                {morePicks.length > 0 ? (
                  <MovieRow
                    title="More Picks for You"
                    movies={morePicks.map((r) => r.movie)}
                    renderItem={(movie) => (
                      <RecommendationCard movie={movie} reason={reasons.get(movie.id) ?? ""} />
                    )}
                    endless={endless}
                  />
                ) : null}
              </>
            ) : (
              <EmptyState
                title="You've seen everything we'd suggest"
                description="Rate or dismiss a few more movies and we'll find new picks."
              />
            )}
            <section className="flex flex-col gap-4" aria-labelledby="taste-heading">
              <h2 id="taste-heading" className="flex items-center gap-2 text-lg font-bold text-text tablet:text-xl">
                <span aria-hidden="true" className="h-5 w-1 rounded-full bg-electric" />
                Your Taste in Numbers
              </h2>
              <ForYouCharts userMovies={userMovies} loaded={loaded} known={recommended} />
            </section>
          </div>
        ) : null}

        {activeTab === "ratings" ? (
          ratedMovies.length === 0 ? (
            <EmptyState
              title="You haven't rated any movies yet"
              description="Rate a few familiar titles and they'll show up here, most recent first."
              actionLabel="Start Rating"
              onAction={() => router.push("/rate")}
            />
          ) : (
            <div className="grid grid-cols-2 gap-6 tablet:grid-cols-3 desktop:grid-cols-5">
              {ratedMovies.map(({ movie, userMovie }) => (
                <div key={movie.id} className="flex flex-col gap-2">
                  <MovieDetailButton movie={movie} className="flex flex-col gap-2">
                    <PosterBlock movie={movie} />
                    <span className="flex flex-col gap-2 px-1">
                      <span className="truncate text-sm font-medium text-text">{movie.title}</span>
                      {movie.release_year !== null ? (
                        <span className="text-xs text-muted">{movie.release_year}</span>
                      ) : null}
                    </span>
                  </MovieDetailButton>
                  {/* Read-only: ten 44px targets don't fit a poster card. Open the movie to change it. */}
                  <span className="px-1">
                    <RatingControl value={userMovie.rating} label={movie.title} />
                  </span>
                </div>
              ))}
            </div>
          )
        ) : null}

        {activeTab === "watchlist" ? (
          watchlistMovies.length === 0 ? (
            <EmptyState
              title="Your watchlist is empty"
              description="Movies you want to watch later will show up here."
              actionLabel="Browse Home"
              onAction={() => router.push("/")}
            />
          ) : (
            <SavedMoviesGrid movies={watchlistMovies} listName="watchlist" onRemove={toggleWatchlist} />
          )
        ) : null}

        {activeTab === "rewatch" ? (
          rewatchMovies.length === 0 ? (
            <EmptyState
              title="Nothing to rewatch yet"
              description="Add movies you've seen to watch them again: open one and choose “Add to rewatch list”."
              actionLabel="See your ratings"
              onAction={() => setActiveTab("ratings")}
            />
          ) : (
            <SavedMoviesGrid movies={rewatchMovies} listName="rewatch list" onRemove={toggleWatchlist} />
          )
        ) : null}

        {activeTab === "preferences" ? <ForYouPreferences /> : null}

        {activeTab === "statistics" ? <ForYouStatistics known={recommended} /> : null}

        {activeTab === "activity" ? <ForYouActivity known={recommended} /> : null}
      </PageContainer>
    </main>
  );
}

/** The Watchlist and Rewatch tabs: posters with a remove button. */
function SavedMoviesGrid({
  movies,
  listName,
  onRemove,
}: {
  movies: CatalogMovie[];
  listName: string;
  onRemove: (movieId: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-6 tablet:grid-cols-3 desktop:grid-cols-5">
      {movies.map((movie) => (
        <div key={movie.id} className="group relative flex flex-col gap-2">
          <MovieDetailButton movie={movie} className="flex flex-col gap-2">
            <PosterBlock movie={movie} />
            <span className="flex flex-col gap-2 px-1">
              <span className="truncate text-sm font-medium text-text">{movie.title}</span>
              <span className="text-xs text-muted">
                {movie.release_year !== null ? `${movie.release_year} · ` : null}
                <span className="text-rating">{formatAudienceRating(movie.vote_average, movie.vote_count)}</span>
              </span>
            </span>
          </MovieDetailButton>
          <button
            type="button"
            aria-label={`Remove ${movie.title} from ${listName}`}
            onClick={() => onRemove(movie.id)}
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-midnight/80 text-text opacity-0 transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric group-hover:opacity-100 group-focus-within:opacity-100"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
