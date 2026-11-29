"use client";

// Client component: next/image only accepts a loader function prop in client
// code (see PosterBlock), and the watchlist button reads user state.

import Image from "next/image";
import type { ReactNode } from "react";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { cx } from "@/lib/cx";
import { formatMovieMeta } from "@/lib/format";
import { useMovieDetail } from "@/lib/movie-detail";
import { formatAudienceRating, hasAudienceRating } from "@/lib/rating-scale";
import { tmdbImageLoader } from "@/lib/tmdb-image";
import { useUserState } from "@/lib/user-state";
import type { CatalogMovie } from "@/types/movie";

const PRIMARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-electric px-6 text-sm font-semibold text-text shadow-[0_8px_32px_-8px_rgba(47,123,255,0.8)] transition-colors hover:bg-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight";
const SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-6 text-sm font-semibold text-text backdrop-blur transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight";

type FeaturedPickProps = {
  movie: CatalogMovie;
  /** The recommender's one-line reason. */
  reason: string;
  /** Small label above the title, e.g. "Your #1 pick" or "Tonight's pick". */
  eyebrow: string;
  /** Heading level for the title, so it fits the page outline. */
  headingLevel?: "h2" | "h3";
  /** Extra content under the buttons (e.g. the ?debug=1 breakdown). */
  children?: ReactNode;
};

/**
 * One recommendation shown large: the backdrop across the card, the poster,
 * title, meta, why it was picked, the synopsis, and two actions (details,
 * watchlist). Outbound/info actions only — never anything that looks like
 * watching here (CLAUDE.md hard rule #1).
 */
export function FeaturedPick({ movie, reason, eyebrow, headingLevel = "h2", children }: FeaturedPickProps) {
  const { openMovie } = useMovieDetail();
  const { getUserMovie, toggleWatchlist } = useUserState();
  const onWatchlist = getUserMovie(movie.id)?.on_watchlist ?? false;
  const Heading = headingLevel;
  const meta = formatMovieMeta(movie);

  return (
    <article className="relative isolate overflow-hidden rounded-2xl border border-border bg-panel">
      {movie.backdrop_path ? (
        <Image
          loader={tmdbImageLoader}
          src={movie.backdrop_path}
          // Decorative: the poster carries the movie's alt text.
          alt=""
          fill
          sizes="(min-width: 1440px) 1296px, 100vw"
          className="-z-20 object-cover object-top"
        />
      ) : null}
      <div
        aria-hidden="true"
        className={cx(
          "absolute inset-0 -z-10",
          movie.backdrop_path
            ? "bg-gradient-to-t from-midnight via-midnight/85 to-midnight/30 tablet:bg-gradient-to-r tablet:from-midnight tablet:via-midnight/85 tablet:to-midnight/20"
            : "bg-gradient-to-br from-raised to-panel",
        )}
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-electric/20 blur-3xl"
      />

      <div className="flex flex-col gap-6 p-6 tablet:flex-row tablet:items-center tablet:gap-8 tablet:p-8 desktop:p-10">
        <button
          type="button"
          // Same action as "More info"; kept out of the Tab order so it isn't announced twice.
          tabIndex={-1}
          aria-hidden="true"
          onClick={(event) => openMovie(movie, event.currentTarget)}
          className="w-36 shrink-0 self-center rounded-xl transition-transform hover:-translate-y-1 tablet:w-48 tablet:self-auto desktop:w-56"
        >
          <PosterBlock
            movie={movie}
            sizes="(min-width: 1200px) 224px, (min-width: 768px) 192px, 144px"
            className="shadow-[0_16px_40px_-12px_rgba(0,0,0,0.9)] ring-1 ring-white/10"
          />
        </button>

        <div className="flex min-w-0 max-w-2xl flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-widest text-soft-blue">{eyebrow}</p>
            <Heading className="break-words text-3xl font-bold leading-tight text-text tablet:text-4xl">
              {movie.title}
            </Heading>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              {meta ? <span>{meta}</span> : null}
              {hasAudienceRating(movie.vote_average, movie.vote_count) ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-rating">
                    {formatAudienceRating(movie.vote_average, movie.vote_count)}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          {reason ? (
            <p className="w-fit rounded-full border border-electric/40 bg-electric/15 px-4 py-2 text-sm font-medium text-text">
              <span aria-hidden="true" className="mr-2">
                ✨
              </span>
              {reason}
            </p>
          ) : null}

          {movie.overview ? <p className="line-clamp-3 text-sm text-text/85 tablet:text-base">{movie.overview}</p> : null}

          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={(event) => openMovie(movie, event.currentTarget)}
              className={PRIMARY_BUTTON}
            >
              More info
            </button>
            <button
              type="button"
              aria-pressed={onWatchlist}
              onClick={() => toggleWatchlist(movie.id)}
              className={cx(
                SECONDARY_BUTTON,
                onWatchlist ? "border-electric bg-raised" : "border-white/20 bg-midnight/50 hover:bg-raised",
              )}
            >
              {onWatchlist ? (
                <>
                  <span aria-hidden="true">✓</span> On watchlist
                </>
              ) : (
                "Add to watchlist"
              )}
            </button>
          </div>
          {children}
        </div>
      </div>
    </article>
  );
}
