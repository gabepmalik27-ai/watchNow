import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { UserPreferences } from "@/types/movie";

/**
 * "Try the demo": a visitor gets their own guest account (Supabase anonymous
 * sign-in), pre-filled with the taste profile below, so Rate, Recommend and
 * For You work without creating an account. Every guest is a separate auth
 * user, so RLS keeps one visitor's changes away from everyone else's.
 *
 * The persona: a sci-fi and thriller fan who loves Nolan and twisty plots,
 * shrugs at big franchise blockbusters and isn't into romance. A few Nolan
 * and Villeneuve films are left unrated on purpose, so they show up as picks.
 */

export const DEMO_DISPLAY_NAME = "Demo guest";

type DemoRating = { movieId: number; rating: number; daysAgo: number };

/** TMDB ids, all in the seeded catalog. Spread over a few weeks so Activity looks lived-in. */
export const DEMO_RATINGS: readonly DemoRating[] = [
  { movieId: 27205, rating: 10, daysAgo: 1 }, // Inception
  { movieId: 157336, rating: 10, daysAgo: 2 }, // Interstellar
  { movieId: 155, rating: 9, daysAgo: 2 }, // The Dark Knight
  { movieId: 603, rating: 9, daysAgo: 3 }, // The Matrix
  { movieId: 496243, rating: 9, daysAgo: 4 }, // Parasite
  { movieId: 550, rating: 8, daysAgo: 5 }, // Fight Club
  { movieId: 807, rating: 8, daysAgo: 6 }, // Se7en
  { movieId: 274, rating: 8, daysAgo: 8 }, // The Silence of the Lambs
  { movieId: 545611, rating: 8, daysAgo: 9 }, // Everything Everywhere All at Once
  { movieId: 76341, rating: 8, daysAgo: 11 }, // Mad Max: Fury Road
  { movieId: 680, rating: 7, daysAgo: 12 }, // Pulp Fiction
  { movieId: 105, rating: 7, daysAgo: 14 }, // Back to the Future
  { movieId: 13, rating: 6, daysAgo: 16 }, // Forrest Gump
  { movieId: 299534, rating: 5, daysAgo: 18 }, // Avengers: Endgame
  { movieId: 8587, rating: 5, daysAgo: 20 }, // The Lion King
  { movieId: 19995, rating: 4, daysAgo: 22 }, // Avatar
  { movieId: 808, rating: 4, daysAgo: 25 }, // Shrek
  { movieId: 194, rating: 3, daysAgo: 27 }, // Amélie
];

/** Seen but not rated: Watched and Rated are independent. */
export const DEMO_WATCHED_UNRATED: readonly number[] = [
  329, // Jurassic Park
];

/** On the watchlist (not yet watched). */
export const DEMO_WATCHLIST: readonly number[] = [
  872585, // Oppenheimer
  438631, // Dune
];

export const DEMO_PREFERENCES: UserPreferences = {
  liked_genres: ["Science Fiction", "Thriller", "Mystery"],
  disliked_genres: ["Romance"],
  favorite_directors: ["Christopher Nolan", "Denis Villeneuve"],
  favorite_actors: ["Leonardo DiCaprio"],
  movie_types: ["Mind-bending", "Heist & crime"],
};

type UserMovieInsert = Database["public"]["Tables"]["user_movies"]["Insert"];

const DAY_MS = 24 * 60 * 60 * 1000;

/** The guest's user_movies rows; `now` is passed in so the output is deterministic. */
export function buildDemoUserMovies(userId: string, now: Date): UserMovieInsert[] {
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY_MS).toISOString();
  const base = { user_id: userId, not_interested: false };
  return [
    ...DEMO_RATINGS.map(({ movieId, rating, daysAgo }) => ({
      ...base,
      movie_id: movieId,
      watched: true,
      rating,
      on_watchlist: false,
      updated_at: at(daysAgo),
    })),
    ...DEMO_WATCHED_UNRATED.map((movieId, i) => ({
      ...base,
      movie_id: movieId,
      watched: true,
      rating: null,
      on_watchlist: false,
      updated_at: at(7 + i),
    })),
    ...DEMO_WATCHLIST.map((movieId, i) => ({
      ...base,
      movie_id: movieId,
      watched: false,
      rating: null,
      on_watchlist: true,
      updated_at: at(3 + i * 7),
    })),
  ];
}

/**
 * Writes the demo profile for the signed-in guest. Uses the caller's own
 * session (anon key + RLS), so it can only ever touch the guest's rows.
 */
export async function seedDemoAccount(
  supabase: SupabaseClient<Database>,
  userId: string,
  now: Date,
): Promise<void> {
  const [movies, preferences, profile] = await Promise.all([
    supabase
      .from("user_movies")
      .upsert(buildDemoUserMovies(userId, now), { onConflict: "user_id,movie_id" }),
    supabase
      .from("user_preferences")
      .upsert(
        { user_id: userId, ...DEMO_PREFERENCES, updated_at: now.toISOString() },
        { onConflict: "user_id" },
      ),
    // Preferences are already set, so the "Set preferences" prompt would only get in the way.
    supabase.from("profiles").update({ preferences_prompt_dismissed: true }).eq("id", userId),
  ]);
  const error = movies.error ?? preferences.error ?? profile.error;
  if (error) throw new Error(error.message);
}
