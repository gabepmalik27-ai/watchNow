"use client";

import { MovieDetailButton } from "@/components/movie/MovieDetailButton";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { formatAudienceRating, hasAudienceRating } from "@/lib/rating-scale";
import type { CatalogMovie } from "@/types/movie";

type MovieCardProps = {
  movie: CatalogMovie;
  /** Muted line under the meta row, e.g. "Directed by Christopher Nolan" in search results. */
  hint?: string | null;
  className?: string;
};

export function MovieCard({ movie, hint, className }: MovieCardProps) {
  const rated = hasAudienceRating(movie.vote_average, movie.vote_count);
  const displayRating = formatAudienceRating(movie.vote_average, movie.vote_count);

  return (
    <MovieDetailButton movie={movie} className={className}>
      {/* Lift + glow on hover/focus; globals.css flattens the motion for reduced-motion users. */}
      <div className="rounded-xl transition duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_8px_24px_-8px_rgba(47,123,255,0.55)] group-focus-visible:-translate-y-1">
        <PosterBlock
          movie={movie}
          className="ring-1 ring-inset ring-white/5 transition duration-200 group-hover:brightness-110"
        />
      </div>
      <div className="px-1 pb-1 pt-2">
        <p className="truncate text-sm font-semibold text-text">{movie.title}</p>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
          {movie.release_year !== null ? (
            <>
              <span>{movie.release_year}</span>
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          {rated ? (
            <span
              aria-label={`Audience rating ${displayRating.replace("/10", "")} out of 10`}
              className="font-medium text-rating"
            >
              {displayRating}
            </span>
          ) : (
            <span className="italic">{displayRating}</span>
          )}
        </div>
        {hint ? <p className="mt-0.5 truncate text-xs text-muted">{hint}</p> : null}
      </div>
    </MovieDetailButton>
  );
}
