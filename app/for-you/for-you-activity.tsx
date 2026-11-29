"use client";

import Link from "next/link";
import { useState } from "react";
import { genreColor } from "@/components/charts/genre-colors";
import { MovieDetailButton } from "@/components/movie/MovieDetailButton";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { FilterChip } from "@/components/ui/FilterChip";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  RATING_MILESTONES,
  TIME_RANGES,
  activityGroup,
  activityKind,
  formatRelativeTime,
  genreOptions,
  inTimeRange,
  milestoneProgress,
  type ActivityGroup,
  type ActivityKind,
  type TimeRangeId,
} from "@/lib/activity";
import { cx } from "@/lib/cx";
import { genresByWatchCount } from "@/lib/profile-stats";
import { RATING_MAX, formatUserRating, ratingLabel } from "@/lib/rating-scale";
import { useMoviesByIds } from "@/lib/use-movies-by-ids";
import { useUserState } from "@/lib/user-state";
import type { CatalogMovie, UserMovie } from "@/types/movie";

/** Entries shown at first, and added by each "Show more". */
const PAGE_SIZE = 10;
/** Distinct genres watched to earn "Genre explorer". */
const GENRE_EXPLORER_AT = 5;

type KindFilter = "all" | "rated" | "watched" | "watchlist";
const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "rated", label: "Ratings" },
  { id: "watched", label: "Watched" },
  { id: "watchlist", label: "Watchlist" },
];

const GROUP_ORDER: ActivityGroup[] = ["Today", "This week", "This month", "Earlier"];

type Entry = {
  userMovie: UserMovie;
  movie: CatalogMovie;
  kind: ActivityKind;
  updatedAt: string | undefined;
};

function describe(entry: Entry): string {
  const { userMovie, kind } = entry;
  switch (kind) {
    case "rated":
      return `You rated it ${ratingLabel(userMovie.rating ?? 0)}`;
    case "watched":
      return "You watched it";
    case "watchlist":
      return "Added to your watchlist";
    case "not_interested":
      return "Marked not interested";
  }
}

function KindBadge({ entry }: { entry: Entry }) {
  const base = "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold";
  switch (entry.kind) {
    case "rated":
      return (
        <span className={cx(base, "border-rating/40 bg-rating/10 text-rating")}>
          {formatUserRating(entry.userMovie.rating ?? 0)}
        </span>
      );
    case "watched":
      return (
        <span className={cx(base, "border-electric/40 bg-electric/15 text-soft-blue")}>
          <span aria-hidden="true">✓</span> Watched
        </span>
      );
    case "watchlist":
      return (
        <span className={cx(base, "border-soft-blue/40 text-soft-blue")}>
          <span aria-hidden="true">+</span> Watchlist
        </span>
      );
    case "not_interested":
      return <span className={cx(base, "border-border bg-raised text-muted")}>Not interested</span>;
  }
}

type FilterSelectProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
};

/** A labelled native <select> styled as a pill (keyboard and screen-reader friendly as is). */
function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      {label}
      <span className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-11 max-w-56 cursor-pointer appearance-none truncate rounded-full border border-border bg-raised py-2 pl-4 pr-10 text-sm font-semibold text-text hover:border-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted">
          ▾
        </span>
      </span>
    </label>
  );
}

type ForYouActivityProps = {
  /** Movies the page already has, so they needn't be fetched. */
  known: CatalogMovie[];
};

/** For You → Activity: a filterable timeline, and "Your Journey" milestones. */
export function ForYouActivity({ known }: ForYouActivityProps) {
  const { userMovies, getUpdatedAt, loaded, ratedCount } = useUserState();
  const [range, setRange] = useState<TimeRangeId>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  /** null = all genres. */
  const [genre, setGenre] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  // Captured once per mount: entries only render client-side after the rows load.
  const [now] = useState(() => Date.now());

  const touched = userMovies.filter((um) => activityKind(um) !== null);
  const { movies, loading } = useMoviesByIds(
    touched.map((um) => um.movie_id),
    known,
  );
  const byId = new Map(movies.map((m) => [m.id, m]));

  // Newest first (array order is oldest → newest touched, so start reversed).
  const time = (e: Entry) => (e.updatedAt ? Date.parse(e.updatedAt) : 0);
  const entries: Entry[] = [...touched]
    .reverse()
    .flatMap((userMovie) => {
      const movie = byId.get(userMovie.movie_id);
      const kind = activityKind(userMovie);
      return movie && kind ? [{ userMovie, movie, kind, updatedAt: getUpdatedAt(userMovie.movie_id) }] : [];
    })
    // Stable sort: rows without a time keep their place after the timed ones.
    .sort((a, b) => time(b) - time(a));

  const genres = genreOptions(entries.map((e) => e.movie));
  // A genre picked earlier that no longer appears (e.g. after un-rating) falls back to all.
  const activeGenre = genre !== null && genres.some((g) => g.genre === genre) ? genre : null;

  const filtered = entries.filter(
    (e) =>
      inTimeRange(e.updatedAt, range, now) &&
      (kindFilter === "all" || e.kind === kindFilter) &&
      (activeGenre === null || e.movie.genres.includes(activeGenre)),
  );
  const ratedInView = filtered.filter((e) => e.kind === "rated");
  const genreAverage =
    ratedInView.length > 0
      ? ratedInView.reduce((sum, e) => sum + (e.userMovie.rating ?? 0), 0) / ratedInView.length
      : null;
  const visible = filtered.slice(0, shown);
  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: visible.filter((e) => activityGroup(e.updatedAt, now) === group),
  })).filter((g) => g.items.length > 0);

  const pending = !loaded || (loading && movies.length < touched.length);
  const rangeLabel = TIME_RANGES.find((r) => r.id === range)?.label ?? "";

  return (
    <div className="grid grid-cols-1 gap-4 desktop:grid-cols-[2fr_1fr]">
      <Panel className="flex flex-col gap-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-text">Recent Activity</h2>
            <div className="flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Show"
                value={range}
                onChange={(value) => {
                  setRange(value as TimeRangeId);
                  setShown(PAGE_SIZE);
                }}
                options={TIME_RANGES.map((r) => ({ value: r.id, label: r.label }))}
              />
              <FilterSelect
                label="Genre"
                value={activeGenre ?? ""}
                onChange={(value) => {
                  setGenre(value === "" ? null : value);
                  setShown(PAGE_SIZE);
                }}
                options={[
                  { value: "", label: "All genres" },
                  ...genres.map((g) => ({ value: g.genre, label: `${g.genre} (${g.count})` })),
                ]}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter activity by type">
            {KIND_FILTERS.map((f) => (
              <FilterChip
                key={f.id}
                label={f.label}
                selected={kindFilter === f.id}
                onClick={() => {
                  setKindFilter(f.id);
                  setShown(PAGE_SIZE);
                }}
              />
            ))}
          </div>
          {activeGenre !== null ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-raised px-4 py-3 text-sm" role="status">
              <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: genreColor(activeGenre) }} />
              <span className="font-semibold text-text">{activeGenre}</span>
              <span className="text-muted">
                · {filtered.length} {filtered.length === 1 ? "movie" : "movies"}
                {genreAverage !== null ? ` · you average ${Math.round(genreAverage * 10) / 10}/${RATING_MAX}` : ""}
              </span>
              <button
                type="button"
                onClick={() => setGenre(null)}
                className="ml-auto min-h-11 rounded px-2 text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                Clear genre
              </button>
            </div>
          ) : null}
        </div>

        {pending ? (
          <div className="flex flex-col gap-4" role="status" aria-label="Loading your activity">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-16 w-11 shrink-0" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted">
              No activity yet. Ratings, watched movies and watchlist adds will show up here.
            </p>
            <Link
              href="/rate"
              className="inline-flex min-h-11 items-center rounded text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
            >
              Rate movies →
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted">
              Nothing {kindFilter === "all" ? "" : `under ${KIND_FILTERS.find((f) => f.id === kindFilter)?.label} `}
              {activeGenre !== null ? `in ${activeGenre} ` : ""}
              {range === "all" ? "yet" : `in the ${rangeLabel.toLowerCase()}`}.
            </p>
            {range !== "all" ? (
              <button
                type="button"
                onClick={() => setRange("all")}
                className="min-h-11 rounded text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                Show all time
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map(({ group, items }) => (
              <section key={group} className="flex flex-col gap-1" aria-label={group}>
                <h3 className="text-xs font-bold uppercase tracking-widest text-soft-blue">{group}</h3>
                <ul className="flex flex-col">
                  {items.map((entry, index) => (
                    <li key={entry.movie.id} className={cx("py-2", index > 0 ? "border-t border-border" : null)}>
                      <MovieDetailButton movie={entry.movie} className="flex items-center gap-4 p-2">
                        <span className="w-11 shrink-0">
                          <PosterBlock movie={entry.movie} sizes="44px" className="rounded-md" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate font-semibold text-text">{entry.movie.title}</span>
                          <span className="text-xs text-muted">
                            {describe(entry)}
                            {entry.updatedAt ? (
                              <>
                                {" · "}
                                <time dateTime={entry.updatedAt} title={new Date(entry.updatedAt).toLocaleString()}>
                                  {formatRelativeTime(entry.updatedAt, now)}
                                </time>
                              </>
                            ) : null}
                          </span>
                        </span>
                        <KindBadge entry={entry} />
                      </MovieDetailButton>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {filtered.length > shown ? (
              <button
                type="button"
                onClick={() => setShown((n) => n + PAGE_SIZE)}
                className="min-h-11 w-fit self-center rounded-full border border-border bg-raised px-6 text-sm font-semibold text-text transition-colors hover:border-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                Show more ({filtered.length - shown} left)
              </button>
            ) : null}
          </div>
        )}
      </Panel>

      <YourJourney entries={entries} ratedCount={loaded ? ratedCount : 0} pending={pending} />
    </div>
  );
}

function ProgressRing({ fraction, value, label }: { fraction: number; value: number; label: string }) {
  const size = 120;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[120px] w-[120px] shrink-0">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--raised)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#journey-ring)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))}
          className="transition-[stroke-dashoffset] duration-700"
        />
        <defs>
          <linearGradient id="journey-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--electric)" />
            <stop offset="100%" stopColor="var(--soft-blue)" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tabular-nums text-text">{value}</span>
        <span className="text-xs text-muted">{label}</span>
      </span>
    </div>
  );
}

function YourJourney({ entries, ratedCount, pending }: { entries: Entry[]; ratedCount: number; pending: boolean }) {
  const { to, fraction } = milestoneProgress(ratedCount);

  const rated = entries.filter((e) => e.kind === "rated");
  const favourite = [...rated].sort(
    (a, b) => (b.userMovie.rating ?? 0) - (a.userMovie.rating ?? 0),
  )[0];
  const genresById = new Map(entries.map((e) => [e.movie.id, e.movie.genres]));
  const watchedGenres = genresByWatchCount(
    entries.map((e) => e.userMovie),
    genresById,
    Infinity,
  );
  const topGenre = watchedGenres[0];
  const genresExplored = watchedGenres.length;

  const badges = [
    ...RATING_MILESTONES.filter((m) => m <= 25).map((m) => ({
      id: `rated-${m}`,
      label: m === 1 ? "First rating" : `${m} ratings`,
      earned: ratedCount >= m,
    })),
    { id: "explorer", label: "Genre explorer", earned: genresExplored >= GENRE_EXPLORER_AT },
  ];

  return (
    <Panel className="flex flex-col gap-6 desktop:self-start">
      <h2 className="text-lg font-bold text-text">Your Journey</h2>

      <div className="flex items-center gap-4">
        <ProgressRing fraction={fraction} value={ratedCount} label="rated" />
        <p className="text-sm text-muted">
          {to === null ? (
            <span className="font-semibold text-text">Every rating milestone reached!</span>
          ) : (
            <>
              <span className="font-semibold text-text">
                {to - ratedCount} more {to - ratedCount === 1 ? "rating" : "ratings"}
              </span>{" "}
              to reach {to}.
            </>
          )}
        </p>
      </div>

      {pending ? null : (
        <dl className="flex flex-col gap-4">
          {favourite ? (
            <div className="flex flex-col gap-2">
              <dt className="text-xs font-bold uppercase tracking-widest text-muted">Favorite so far</dt>
              <dd>
                <MovieDetailButton movie={favourite.movie} className="flex items-center gap-3 p-1">
                  <span className="w-10 shrink-0">
                    <PosterBlock movie={favourite.movie} sizes="40px" className="rounded-md" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-text">{favourite.movie.title}</span>
                    <span className="text-xs text-rating">{formatUserRating(favourite.userMovie.rating ?? 0)}</span>
                  </span>
                </MovieDetailButton>
              </dd>
            </div>
          ) : null}
          {topGenre ? (
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-bold uppercase tracking-widest text-muted">Most-watched genre</dt>
              <dd className="flex items-center gap-2 text-sm font-semibold text-text">
                <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: genreColor(topGenre.genre) }} />
                {topGenre.genre}
                <span className="font-normal text-muted">
                  · {topGenre.count} {topGenre.count === 1 ? "movie" : "movies"}
                </span>
              </dd>
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <dt className="text-xs font-bold uppercase tracking-widest text-muted">Genres explored</dt>
            <dd className="text-sm font-semibold text-text">{genresExplored}</dd>
          </div>
        </dl>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted">Milestones</h3>
        <ul className="flex flex-wrap gap-2">
          {badges.map((badge) => (
            <li
              key={badge.id}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
                badge.earned ? "border-electric bg-electric/20 text-text" : "border-dashed border-border text-muted",
              )}
            >
              {/* ✓ / 🔒 so earned isn't shown by color alone. */}
              <span aria-hidden="true">{badge.earned ? "✓" : "🔒"}</span>
              {badge.label}
              <span className="sr-only">{badge.earned ? "(earned)" : "(not yet earned)"}</span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
