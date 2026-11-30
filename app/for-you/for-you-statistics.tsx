"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { genreColor } from "@/components/charts/genre-colors";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/lib/cx";
import { genresByWatchCount, topGenresByRating } from "@/lib/profile-stats";
import { RATING_MAX } from "@/lib/rating-scale";
import {
  decadeBuckets,
  directorsOf,
  leadCastOf,
  mainstreamLabel,
  mainstreamScore,
  runtimeBuckets,
  topBucket,
  topPeople,
  type Bucket,
  type PersonStat,
  type SeenMovie,
} from "@/lib/taste-profile";
import { useMoviesByIds } from "@/lib/use-movies-by-ids";
import { useUserState } from "@/lib/user-state";
import type { CatalogMovie } from "@/types/movie";

function PrefCard({
  icon,
  title,
  headline,
  children,
}: {
  icon: string;
  title: string;
  /** The one-line takeaway, e.g. "Mostly 2010s". */
  headline: string | null;
  children: ReactNode;
}) {
  return (
    <Panel className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-bold uppercase tracking-widest text-muted">{title}</h2>
          {headline ? <p className="text-lg font-bold text-text">{headline}</p> : null}
        </div>
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-electric/15 text-lg"
        >
          {icon}
        </span>
      </div>
      {children}
    </Panel>
  );
}

function NotEnough({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <p className="text-sm text-muted">{children}</p>
      <Link
        href="/rate"
        className="inline-flex min-h-11 items-center rounded text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
      >
        Rate movies →
      </Link>
    </div>
  );
}

/** Labelled horizontal bars; the count is printed, so the bar is decoration. */
function MiniBars({ buckets, highlight }: { buckets: Bucket[]; highlight: string | null }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  return (
    <ul className="flex flex-col gap-2">
      {buckets.map((b) => (
        <li key={b.key} className="grid grid-cols-[96px_1fr_24px] items-center gap-2 text-sm">
          <span className={cx("truncate", b.key === highlight ? "font-semibold text-text" : "text-muted")}>{b.label}</span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-raised">
            <span
              className={cx("block h-full rounded-full", b.key === highlight ? "bg-electric" : "bg-soft-blue/50")}
              style={{ width: `${(b.count / max) * 100}%` }}
            />
          </span>
          <span className="text-right tabular-nums text-muted">{b.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** 8.5 → "8.5", 10 → "10". */
const formatAverage = (n: number) => String(Math.round(n * 10) / 10);

function PeopleList({ people }: { people: PersonStat[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {people.map((p, i) => (
        <li key={p.name} className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cx(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              i === 0 ? "bg-electric text-text" : "bg-raised text-muted",
            )}
          >
            {i + 1}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold text-text">{p.name}</span>
            <span className="text-xs text-muted">
              {p.count} {p.count === 1 ? "movie" : "movies"}
              {p.average !== null ? ` · you average ${formatAverage(p.average)}/${RATING_MAX}` : ""}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

type ForYouStatisticsProps = {
  /** Movies the page already has, so they needn't be fetched. */
  known: CatalogMovie[];
};

/**
 * For You → Statistics: what the user's ratings and watched movies say
 * about their taste. Read-only and learned; what the user *says* they like
 * is edited separately in For You → Preferences (for-you-preferences.tsx).
 */
export function ForYouStatistics({ known }: ForYouStatisticsProps) {
  const { userMovies, loaded } = useUserState();
  const seenRows = userMovies.filter((um) => um.watched || um.rating !== null);
  const { movies, loading } = useMoviesByIds(
    seenRows.map((um) => um.movie_id),
    known,
  );
  const byId = new Map(movies.map((m) => [m.id, m]));
  const seen: SeenMovie[] = seenRows.flatMap((userMovie) => {
    const movie = byId.get(userMovie.movie_id);
    return movie ? [{ userMovie, movie }] : [];
  });

  const intro = (
    <p className="text-sm text-muted">
      Learned from the movies you&rsquo;ve rated and watched. The more you rate, the sharper this gets.
    </p>
  );

  if (!loaded || (loading && movies.length < seenRows.length)) {
    return (
      <div className="flex flex-col gap-4">
        {intro}
        <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop:grid-cols-3" role="status" aria-label="Loading your taste profile">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-48 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const genresById = new Map(movies.map((m) => [m.id, m.genres]));
  const ratedGenres = topGenresByRating(userMovies, genresById, 6);
  const watchedGenres = genresByWatchCount(userMovies, genresById, 6);
  const genreChips =
    ratedGenres.length > 0
      ? ratedGenres.map((g) => ({ genre: g.genre, detail: `${g.average.toFixed(1)}/${RATING_MAX}` }))
      : watchedGenres.map((g) => ({ genre: g.genre, detail: `${g.count} watched` }));

  const runtimes = runtimeBuckets(seen);
  const usualRuntime = topBucket(runtimes);
  const decades = decadeBuckets(seen);
  const usualDecade = topBucket(decades);
  const mainstream = mainstreamScore(seen);
  const directors = topPeople(seen, directorsOf);
  const actors = topPeople(seen, leadCastOf);

  return (
    <div className="flex flex-col gap-4">
      {intro}
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
        <PrefCard
          icon="🍿"
          title="Favorite genres"
          headline={genreChips[0] ? `${genreChips[0].genre} comes first` : null}
        >
          {genreChips.length === 0 ? (
            <NotEnough>Rate a few movies and your favorite genres will appear here.</NotEnough>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {genreChips.map((chip, i) => (
                <li
                  key={chip.genre}
                  className={cx(
                    "inline-flex items-center gap-2 rounded-full border border-border bg-raised font-semibold text-text",
                    i === 0 ? "px-4 py-2 text-base" : "px-3 py-1.5 text-sm",
                  )}
                >
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: genreColor(chip.genre) }} />
                  {chip.genre}
                  <span className="text-xs font-normal text-muted">{chip.detail}</span>
                </li>
              ))}
            </ul>
          )}
        </PrefCard>

        <PrefCard
          icon="⏱️"
          title="Runtime"
          headline={usualRuntime ? `Usually ${usualRuntime.label.replace("Under", "under")}` : null}
        >
          {usualRuntime ? (
            <MiniBars buckets={runtimes} highlight={usualRuntime.key} />
          ) : (
            <NotEnough>Your usual movie length shows up after a few ratings.</NotEnough>
          )}
        </PrefCard>

        <PrefCard icon="📅" title="Movie era" headline={usualDecade ? `Mostly the ${usualDecade.label}` : null}>
          {usualDecade ? (
            <MiniBars buckets={decades} highlight={usualDecade.key} />
          ) : (
            <NotEnough>Rate movies from any decade to see your era.</NotEnough>
          )}
        </PrefCard>

        <PrefCard icon="🧭" title="Viewing style" headline={mainstream !== null ? mainstreamLabel(mainstream) : null}>
          {mainstream === null ? (
            <NotEnough>We&rsquo;ll place you between hidden gems and blockbusters once you&rsquo;ve rated a few.</NotEnough>
          ) : (
            <div className="flex flex-col gap-2">
              <div
                role="img"
                aria-label={`${Math.round(mainstream * 100)}% of the way from hidden gems to blockbusters`}
                className="relative h-3 rounded-full bg-gradient-to-r from-soft-blue/30 via-electric/60 to-electric"
              >
                <span
                  className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-panel bg-text shadow"
                  style={{ left: `${mainstream * 100}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted">
                <span>💎 Hidden gems</span>
                <span>🎟️ Blockbusters</span>
              </div>
            </div>
          )}
        </PrefCard>

        <PrefCard icon="🎬" title="Favorite directors" headline={directors[0]?.name ?? null}>
          {directors.length === 0 ? (
            <NotEnough>Directors of movies you love will show up here.</NotEnough>
          ) : (
            <PeopleList people={directors} />
          )}
        </PrefCard>

        <PrefCard icon="🎭" title="Favorite actors" headline={actors[0]?.name ?? null}>
          {actors.length === 0 ? (
            <NotEnough>Actors from movies you love will show up here.</NotEnough>
          ) : (
            <PeopleList people={actors} />
          )}
        </PrefCard>
      </div>
    </div>
  );
}
