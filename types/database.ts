import type { Movie, Profile, SearchResult, UserMovieRow, UserPreferencesRow } from "@/types/movie";

/**
 * Hand-written Supabase schema type for the tables WatchNow uses. Keeps
 * supabase-js queries typed (column names are checked) without codegen.
 * Must match supabase/migrations/.
 */
export type MovieInsert = Omit<Movie, "release_year" | "tmdb_synced_at"> & {
  tmdb_synced_at?: string;
};

export type UserMovieInsert = Omit<UserMovieRow, "updated_at"> & { updated_at?: string };

export type UserPreferencesInsert = Pick<UserPreferencesRow, "user_id"> &
  Partial<Omit<UserPreferencesRow, "user_id">>;

export type Database = {
  public: {
    Tables: {
      movies: {
        Row: Movie;
        Insert: MovieInsert;
        Update: Partial<MovieInsert>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Omit<Profile, "created_at" | "hide_seen" | "preferences_prompt_dismissed"> & {
          created_at?: string;
          hide_seen?: boolean;
          preferences_prompt_dismissed?: boolean;
        };
        Update: Partial<Pick<Profile, "display_name" | "hide_seen" | "preferences_prompt_dismissed">>;
        Relationships: [];
      };
      user_movies: {
        Row: UserMovieRow;
        Insert: UserMovieInsert;
        Update: Partial<UserMovieInsert>;
        Relationships: [];
      };
      user_preferences: {
        Row: UserPreferencesRow;
        Insert: UserPreferencesInsert;
        Update: Partial<UserPreferencesInsert>;
        Relationships: [];
      };
    };
    Views: {
      movie_genres: {
        Row: { name: string };
        Relationships: [];
      };
    };
    Functions: {
      search_catalog: {
        Args: { q: string; genre?: string | null; max_results?: number };
        Returns: SearchResult[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
