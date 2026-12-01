"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MovieCard } from "@/components/movie/MovieCard";
import { MovieDetailButton } from "@/components/movie/MovieDetailButton";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { PageContainer } from "@/components/layout/PageContainer";
import { EmptyState } from "@/components/ui/EmptyState";
import { HideSeenNote } from "@/components/ui/HideSeenNote";
import { FilterChip } from "@/components/ui/FilterChip";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { BROWSE_SORTS, BROWSE_SORT_LABELS, DEFAULT_BROWSE_SORT, type BrowseSort } from "@/lib/browse";
import { formatMatchHint, formatMovieMeta } from "@/lib/format";
import { formatAudienceRating } from "@/lib/rating-scale";
import { genreForQuery } from "@/lib/genre-words";
import { useBrowse, type BrowseState } from "@/lib/use-browse";
import { useSeenFilter } from "@/lib/use-hide-seen";
import { useMovieSearch } from "@/lib/use-movie-search";

/** Posters in the "Animation movies" section above title matches. */
const GENRE_PREVIEW_COUNT = 10;

const OUTLINE_BUTTON =
  "inline-flex min-h-11 items-center rounded-full border border-border bg-panel px-5 text-sm font-semibold text-text transition-colors hover:border-soft-blue hover:bg-raised disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight";

type SearchClientProps = {
  /** Every genre in the catalog, alphabetical (from getGenres on the server). */
  genres: string[];
  /** The ?q= the page was rendered with (from the header search or a shared link). */
  initialQuery: string;
  /** ?genre= from a browse link (e.g. /search?genre=Comedy); null when absent or unknown. */
  initialGenre: string | null;
  /** ?sort= from a browse link; null when absent. */
  initialSort: BrowseSort | null;
};

export function SearchClient({ genres, initialQuery, initialGenre, initialSort }: SearchClientProps) {
  const [query, setQuery] = useState(initialQuery);
  const [genre, setGenre] = useState<string | null>(initialGenre);
  /** A picked sort; browse mode with no genre (all movies) needs one. */
  const [sort, setSort] = useState<BrowseSort | null>(initialSort);

  // A header search submitted while already on /search changes ?q without
  // remounting this component, so adopt the new value. Typing here never
  // writes ?q, so this only fires on navigation.
  const urlQuery = useSearchParams().get("q") ?? "";
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    setQuery(urlQuery);
    setGenre(null);
    setSort(null);
  }

  const typed = query.trim();
  // Browse mode: no text, and a genre or a sort picked. It pages through the
  // whole catalog instead of search's 40 best matches.
  const browsing = typed === "" && (genre !== null || sort !== null);
  const browseSort = sort ?? DEFAULT_BROWSE_SORT;
  const search = useMovieSearch(query, typed ? genre : null);
  const browse = useBrowse(genre, browseSort, browsing);

  // Browse mode lives in the URL (?genre=&sort=), so it can be shared and
  // survives a reload. Only written while browsing, or when leaving it, so a
  // header search's ?q is left alone.
  const wasBrowsing = useRef(browsing);
  useEffect(() => {
    if (!browsing && !wasBrowsing.current) return;
    wasBrowsing.current = browsing;
    const params = new URLSearchParams();
    if (browsing && genre) params.set("genre", genre);
    if (browsing && sort) params.set("sort", sort);
    const next = params.size > 0 ? `/search?${params}` : "/search";
    if (window.location.pathname + window.location.search === next) return;
    // The new URL has no ?q; mark that as seen so it doesn't clear the search box.
    setSeenUrlQuery("");
    window.history.replaceState(null, "", next);
  }, [browsing, genre, sort]);

  // The query the shown results belong to, so every result group updates together.
  const q = search.query.toLowerCase();
  const matchedMovies = search.results;

  // "animated", "sci-fi", "comedies": the text names a genre, so lead with it.
  const namedGenre = useMemo(() => genreForQuery(search.query, genres), [search.query, genres]);
  const preview = useBrowse(namedGenre, DEFAULT_BROWSE_SORT, !browsing && namedGenre !== null && genre === null);

  /** Leaves the text behind and browses the whole genre. */
  function browseGenre(name: string) {
    setQuery("");
    setGenre(name);
  }

  function toggleGenre(next: string) {
    // The text only named this genre ("animated", "anim"), so filtering titles
    // by it would hide most of the genre: browse the genre instead.
    if (typed && (genreForQuery(typed, genres) === next || next.toLowerCase().startsWith(typed.toLowerCase()))) {
      browseGenre(next);
      return;
    }
    setGenre((current) => (current === next ? null : next));
  }

  const matchedGenres = useMemo(() => {
    if (!q) return [];
    return genres.filter((g) => g.toLowerCase().includes(q) || g === namedGenre);
  }, [q, genres, namedGenre]);

  const showGenrePreview = namedGenre !== null && search.genre === null && preview.movies.length > 0;
  // With a genre section on top, title matches are a plain grid, not a "Top result".
  const topResult = showGenrePreview ? undefined : matchedMovies[0];
  const restMovies = showGenrePreview ? matchedMovies : matchedMovies.slice(1);
  const hasQuery = search.status !== "idle";
  // Fuzzy rows only come back when nothing matched exactly, so they arrive all together.
  const onlyCloseMatches =
    matchedMovies.length > 0 && matchedMovies.every((movie) => movie.match_kind === "fuzzy");
  const noResults =
    search.status === "done" &&
    matchedMovies.length === 0 &&
    matchedGenres.length === 0;

  return (
    <main className="pb-16 pt-8">
      <PageContainer className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <h1 className="text-2xl font-bold text-text">Search WatchNow</h1>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search movies, people, or genres..."
            aria-label="Search WatchNow"
            className="h-12 w-full max-w-2xl rounded-full border border-border bg-panel px-5 text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
          />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by genre">
            {genres.map((name) => (
              <FilterChip
                key={name}
                label={name}
                selected={genre === name}
                onClick={() => toggleGenre(name)}
              />
            ))}
          </div>
        </div>

        {browsing ? (
          <BrowseResults
            genre={genre}
            sort={browseSort}
            onSort={setSort}
            browse={browse}
          />
        ) : !hasQuery ? (
          <p className="text-muted">
            Start typing to search movies, people, and genres, or pick a genre.
          </p>
        ) : search.status === "error" ? (
          <EmptyState
            title="Search is unavailable right now"
            description="We couldn't reach the movie catalog. Try again in a moment."
          />
        ) : search.status === "loading" && matchedMovies.length === 0 ? (
          <p className="text-muted" role="status">
            Searching…
          </p>
        ) : noResults ? (
          <EmptyState
            title={`No results for "${[search.query, search.genre].filter(Boolean).join(" in ")}"`}
            description="Check the spelling, or try browsing by one of these genres instead."
          >
            <div className="flex flex-wrap justify-center gap-2">
              {genres.map((name) => (
                <FilterChip
                  key={name}
                  label={name}
                  onClick={() => {
                    setQuery("");
                    setGenre(name);
                  }}
                />
              ))}
            </div>
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-10">
            {showGenrePreview ? (
              <section className="flex flex-col gap-3" aria-labelledby="genre-preview-heading">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 id="genre-preview-heading" className="text-lg font-bold text-text">
                    {namedGenre} movies
                  </h2>
                  <button type="button" onClick={() => browseGenre(namedGenre)} className={OUTLINE_BUTTON}>
                    Browse all {namedGenre}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4 tablet:grid-cols-3 desktop:grid-cols-5">
                  {preview.movies.slice(0, GENRE_PREVIEW_COUNT).map((movie) => (
                    <MovieCard key={movie.id} movie={movie} />
                  ))}
                </div>
              </section>
            ) : null}

            {onlyCloseMatches ? (
              <p className="text-muted">
                No exact matches. Showing close matches for &quot;{search.query}&quot;.
              </p>
            ) : null}

            {topResult ? (
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-bold text-text">Top result</h2>
                <Panel className="flex flex-col gap-4 tablet:flex-row">
                  <MovieDetailButton movie={topResult} pointerOnly className="tablet:w-40 tablet:shrink-0">
                    <PosterBlock movie={topResult} sizes="(min-width: 768px) 160px, 100vw" />
                  </MovieDetailButton>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-xl font-bold text-text">
                      <MovieDetailButton movie={topResult} className="w-auto rounded px-0 hover:bg-transparent hover:underline">
                        {topResult.title}
                      </MovieDetailButton>
                    </h3>
                    <p className="text-sm text-muted">
                      {formatMovieMeta(topResult)}
                    </p>
                    {formatMatchHint(topResult) ? (
                      <p className="text-sm text-muted">{formatMatchHint(topResult)}</p>
                    ) : null}
                    <p className="text-sm text-text">{topResult.overview}</p>
                    <p className="text-sm text-rating">
                      {formatAudienceRating(topResult.vote_average, topResult.vote_count)}
                    </p>
                  </div>
                </Panel>
              </section>
            ) : null}

            {restMovies.length > 0 ? (
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-bold text-text">
                  {showGenrePreview ? <>Titles matching &ldquo;{search.query}&rdquo;</> : "Movies"}
                </h2>
                <div className="grid grid-cols-2 gap-4 tablet:grid-cols-3 desktop:grid-cols-5">
                  {restMovies.map((movie) => (
                    <MovieCard key={movie.id} movie={movie} hint={formatMatchHint(movie)} />
                  ))}
                </div>
              </section>
            ) : null}

            {matchedGenres.length > 0 ? (
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-bold text-text">Genres</h2>
                <div className="flex flex-wrap gap-2">
                  {matchedGenres.map((name) => (
                    <FilterChip
                      key={name}
                      label={name}
                      selected={genre === name}
                      onClick={() => toggleGenre(name)}
                    />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </PageContainer>
    </main>
  );
}

type BrowseResultsProps = {
  genre: string | null;
  sort: BrowseSort;
  onSort: (sort: BrowseSort) => void;
  browse: BrowseState & { loadMore: () => void };
};

/** Browse mode: a genre (or everything) in pages of BROWSE_PAGE_SIZE, with a sort. */
function BrowseResults({ genre, sort, onSort, browse }: BrowseResultsProps) {
  // Settings → "Hide them": seen movies drop out of the grid (typed search is never filtered).
  const notHiddenAsSeen = useSeenFilter();
  const movies = browse.movies.filter(notHiddenAsSeen);
  const gridRef = useRef<HTMLDivElement>(null);
  /** Index of the first card "Show more" is loading, so focus can move to it. */
  const focusFrom = useRef<number | null>(null);

  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || movies.length <= from) return;
    focusFrom.current = null;
    gridRef.current?.querySelector<HTMLElement>(`[data-browse-index="${from}"] button`)?.focus();
  }, [movies.length]);

  function showMore() {
    focusFrom.current = movies.length;
    browse.loadMore();
  }

  const title = genre ?? "All movies";
  return (
    <section className="flex flex-col gap-6" aria-labelledby="browse-heading">
      <div className="flex flex-col gap-3">
        <h2 id="browse-heading" className="flex items-center gap-2 text-xl font-bold text-text">
          <span aria-hidden="true" className="h-5 w-1 rounded-full bg-electric" />
          {title}
          <span className="text-base font-medium text-muted">· {BROWSE_SORT_LABELS[sort]}</span>
        </h2>
        <HideSeenNote />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sort by">
          {BROWSE_SORTS.map((option) => (
            <FilterChip
              key={option}
              label={BROWSE_SORT_LABELS[option]}
              selected={option === sort}
              onClick={() => onSort(option)}
            />
          ))}
        </div>
      </div>

      {browse.status === "error" ? (
        <EmptyState
          title="Browsing is unavailable right now"
          description="We couldn't reach the movie catalog. Try again in a moment."
        />
      ) : browse.status === "loading" || browse.status === "idle" ? (
        <div className="grid grid-cols-2 gap-4 tablet:grid-cols-3 desktop:grid-cols-5" role="status" aria-label={`Loading ${title}`}>
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="aspect-[2/3] w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : movies.length === 0 && !browse.hasMore ? (
        <EmptyState title={`No ${title} movies to show`} description="Try another sort or genre." />
      ) : (
        <>
          <div ref={gridRef} className="grid grid-cols-2 gap-4 tablet:grid-cols-3 desktop:grid-cols-5">
            {movies.map((movie, i) => (
              <div key={movie.id} data-browse-index={i}>
                <MovieCard movie={movie} />
              </div>
            ))}
          </div>
          {browse.moreError ? (
            <p role="alert" className="text-sm text-muted">
              Couldn&rsquo;t load more movies. Try again.
            </p>
          ) : null}
          {browse.hasMore ? (
            <button type="button" onClick={showMore} disabled={browse.loadingMore} className={`${OUTLINE_BUTTON} self-center`}>
              {browse.loadingMore ? "Loading…" : "Show more"}
            </button>
          ) : (
            <p className="self-center text-sm text-muted">That&rsquo;s all {movies.length} movies.</p>
          )}
        </>
      )}
    </section>
  );
}
