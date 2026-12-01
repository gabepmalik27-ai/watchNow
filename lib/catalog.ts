import "server-only";

import { getCatalogClient } from "@/lib/supabase-server";
import { BROWSE_PAGE_SIZE, BROWSE_TOP_RATED_MIN_VOTES, type RowSort } from "@/lib/browse";
import type { CatalogMovie, SearchResult } from "@/types/movie";

/**
 * The only module that queries public.movies. Everything else (server
 * pages, route handlers) goes through these functions.
 */

const CATALOG_COLUMNS =
  "id, title, overview, release_year, runtime_min, vote_average, vote_count, poster_path, backdrop_path, genres, director, top_cast";

/** Movies each Home row renders on the server; scrolling loads the rest. */
const ROW_SIZE = 20;
export const MAX_IDS_PER_CALL = 100;
const SEARCH_LIMIT = 40;
export const HOME_GENRES = ["Action", "Comedy", "Drama", "Science Fiction", "Horror"] as const;

export type HomeRow = {
  title: string;
  movies: CatalogMovie[];
  /** The browse list the row is the start of; it continues from /api/browse as it's scrolled. */
  genre: string | null;
  sort: RowSort;
};

function movies() {
  return getCatalogClient().from("movies").select(CATALOG_COLUMNS);
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(`Catalog query failed: ${result.error.message}`);
  return result.data as T;
}

const DESC = { ascending: false, nullsFirst: false } as const;

const HOME_ROWS: readonly { title: string; genre: string | null; sort: RowSort }[] = [
  { title: "Trending Now", genre: null, sort: "popular" },
  { title: "New Releases", genre: null, sort: "new" },
  { title: "Top Rated", genre: null, sort: "top" },
  ...HOME_GENRES.map((genre) => ({ title: genre, genre, sort: "popular" as const })),
];

/** Home's rows: the start of each browse list, so scrolling continues the same order. */
export async function getHomeRows(): Promise<HomeRow[]> {
  const pages = await Promise.all(HOME_ROWS.map(({ genre, sort }) => browseMovies({ genre, sort, page: 0 })));
  return HOME_ROWS.map((row, index) => ({ ...row, movies: pages[index].movies.slice(0, ROW_SIZE) }));
}

export type BrowsePage = { movies: CatalogMovie[]; hasMore: boolean };

/**
 * One page of browse mode, or of an endless row: every movie (or one
 * genre's), sorted. Each sort ends with id, so pages never overlap or skip
 * a movie.
 */
export async function browseMovies({
  genre,
  sort,
  page,
}: {
  genre: string | null;
  sort: RowSort;
  page: number;
}): Promise<BrowsePage> {
  let query = movies();
  if (genre) query = query.contains("genres", [genre]);
  if (sort === "popular") query = query.order("popularity", DESC);
  if (sort === "top") {
    query = query.gte("vote_count", BROWSE_TOP_RATED_MIN_VOTES).order("vote_average", DESC).order("vote_count", DESC);
  }
  if (sort === "new") {
    query = query.lte("release_date", new Date().toISOString().slice(0, 10)).order("release_date", DESC);
  }
  // Same order as getCandidatePool, so Rate's row continues past its pool.
  if (sort === "familiar") query = query.order("vote_count", DESC);
  const from = page * BROWSE_PAGE_SIZE;
  // One extra row says whether there's another page.
  const rows = unwrap(await query.order("id", { ascending: true }).range(from, from + BROWSE_PAGE_SIZE));
  return { movies: rows.slice(0, BROWSE_PAGE_SIZE), hasMore: rows.length > BROWSE_PAGE_SIZE };
}

/** Rows for the given ids, in the order the ids were given. Missing ids are dropped. */
export async function getMoviesByIds(ids: number[]): Promise<CatalogMovie[]> {
  if (ids.length === 0) return [];
  if (ids.length > MAX_IDS_PER_CALL) {
    throw new Error(`getMoviesByIds accepts at most ${MAX_IDS_PER_CALL} ids`);
  }
  const rows = unwrap(await movies().in("id", ids));
  const byId = new Map(rows.map((movie) => [movie.id, movie]));
  return ids.map((id) => byId.get(id)).filter((movie): movie is CatalogMovie => Boolean(movie));
}

/**
 * Ranked search through public.search_catalog: title tiers, then director and
 * cast matches, with a trigram fallback for typos. Accents and punctuation
 * are ignored.
 */
export async function searchMovies(q: string, genre?: string): Promise<SearchResult[]> {
  return unwrap(
    await getCatalogClient().rpc("search_catalog", {
      q,
      genre: genre ?? null,
      max_results: SEARCH_LIMIT,
    }),
  );
}

/** The n most-voted movies: the pool Rate and Recommend filter from. */
export async function getCandidatePool(n: number): Promise<CatalogMovie[]> {
  return unwrap(await movies().order("vote_count", DESC).limit(n));
}

export async function getGenres(): Promise<string[]> {
  const rows = unwrap(
    await getCatalogClient().from("movie_genres").select("name").order("name", { ascending: true }),
  );
  return rows.map((row) => row.name);
}
