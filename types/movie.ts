/** One row of public.movies (supabase/migrations/0001_movies.sql). */
export type Movie = {
  id: number; // TMDB id, primary key of public.movies
  title: string;
  overview: string | null;
  release_date: string | null; // ISO yyyy-mm-dd
  release_year: number | null; // generated from release_date
  runtime_min: number | null;
  vote_average: number | null; // 0–10, as TMDB returns it
  vote_count: number | null;
  popularity: number | null;
  original_language: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: string[];
  keywords: string[];
  director: string | null;
  top_cast: string[];
  tmdb_synced_at: string; // ISO timestamp
};

/** The columns lib/catalog.ts selects for the UI. A full Movie is assignable to it. */
export type CatalogMovie = Pick<
  Movie,
  | "id"
  | "title"
  | "overview"
  | "release_year"
  | "runtime_min"
  | "vote_average"
  | "vote_count"
  | "poster_path"
  | "backdrop_path"
  | "genres"
  | "director"
  | "top_cast"
>;

/**
 * One row of public.search_catalog (supabase/migrations/0005_search.sql).
 * match_person is the director or cast name behind a "director" / "cast" match.
 */
export type SearchResult = CatalogMovie & {
  match_kind: "title" | "director" | "cast" | "fuzzy" | "genre";
  match_person: string | null;
};

export type UserMovie = {
  movie_id: number;
  watched: boolean;
  rating: number | null; // integer 1–10 (lib/rating-scale.ts), null if unrated
  not_interested: boolean;
  on_watchlist: boolean; // wants to watch later; cleared once watched
};

/** One row of public.user_movies (supabase/migrations/0002_accounts.sql). */
export type UserMovieRow = UserMovie & {
  user_id: string; // auth.users id
  updated_at: string; // ISO timestamp
};

/**
 * What a user says they like (supabase/migrations/0007_user_preferences.sql).
 * Names are matched to the catalog case-insensitively; movie_types are
 * MOVIE_TYPES keys from lib/recommender/constants.ts.
 */
export type UserPreferences = {
  liked_genres: string[];
  disliked_genres: string[];
  favorite_directors: string[];
  favorite_actors: string[];
  movie_types: string[];
};

/** One row of public.user_preferences. */
export type UserPreferencesRow = UserPreferences & {
  user_id: string; // auth.users id
  updated_at: string; // ISO timestamp
};

/** One row of public.profiles (supabase/migrations/0002_accounts.sql). */
export type Profile = {
  id: string; // auth.users id
  display_name: string;
  /** Settings → "Movies you've already seen: Hide them" (migration 0008). */
  hide_seen: boolean;
  /** "Not now" on the preferences prompt (migration 0009). */
  preferences_prompt_dismissed: boolean;
  created_at: string; // ISO timestamp
};

/**
 * The columns the recommender reads for pool and user movies
 * (lib/recommendation-pool.ts). A full Movie is assignable to it.
 */
export type RecMovie = Pick<
  Movie,
  | "id"
  | "title"
  | "genres"
  | "keywords"
  | "director"
  | "top_cast"
  | "vote_average"
  | "vote_count"
  | "popularity"
  | "runtime_min"
  | "poster_path"
  | "backdrop_path"
  | "release_year"
>;

/** The user_movies columns the recommender reads. */
export type RecUserRow = Pick<
  UserMovieRow,
  "movie_id" | "watched" | "rating" | "on_watchlist" | "not_interested" | "updated_at"
>;
