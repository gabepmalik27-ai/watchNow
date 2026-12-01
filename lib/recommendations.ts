import "server-only";

import { unstable_cache } from "next/cache";
import { getMoviesByIds } from "@/lib/catalog";
import { utcDay } from "@/lib/day";
import { pickRecommendArt, type RecommendArt } from "@/lib/recommend-art";
import { fetchFeatureMovies, fetchPool } from "@/lib/recommendation-pool";
import {
  rankForContext,
  rankForYou,
  type RecommendContext,
  type RecommendationResponse,
  type RecommendationSet,
} from "@/lib/recommender";
import {
  FOR_YOU_LIMIT,
  FOR_YOU_PINNED,
  FOR_YOU_ROTATION_DEPTH,
  RECOMMEND_RESULT_COUNT,
} from "@/lib/recommender/constants";
import { rotateForDay } from "@/lib/recommender/rotate";
import { EMPTY_PREFERENCES } from "@/lib/recommender/preferences";
import { preferenceOptions, type PreferenceOptions } from "@/lib/preference-options";
import { createSupabaseServerClient, getCatalogClient } from "@/lib/supabase-server";
import type { RecMovie, RecUserRow, UserPreferences } from "@/types/movie";

/**
 * Server entry point for recommendations: loads inputs, runs the pure
 * scorer in lib/recommender/, and attaches catalog rows to the results.
 */

/** The candidate pool, cached for a day (the catalog is reseeded rarely). */
const getPool = unstable_cache(() => fetchPool(getCatalogClient()), ["rec-pool-v1"], {
  revalidate: 86400,
});

type UserInputs = {
  rows: RecUserRow[];
  userFeatures: RecMovie[];
  pool: RecMovie[];
  preferences: UserPreferences | null;
};

/**
 * PostgREST/Postgres codes for "the table doesn't exist": migration 0007 not
 * run yet. Recommendations then work exactly as before instead of failing.
 */
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

const PREFERENCE_COLUMNS = "liked_genres, disliked_genres, favorite_directors, favorite_actors, movie_types";

/** The signed-in user's rows (RLS-limited) plus the pool; null when signed out. */
async function loadInputs(): Promise<UserInputs | null> {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const [pool, rowsResult, prefsResult] = await Promise.all([
    getPool(),
    supabase
      .from("user_movies")
      .select("movie_id, watched, rating, on_watchlist, not_interested, updated_at"),
    supabase
      .from("user_preferences")
      .select(PREFERENCE_COLUMNS)
      .maybeSingle(),
  ]);
  if (rowsResult.error) throw new Error(`user_movies query failed: ${rowsResult.error.message}`);
  if (prefsResult.error && !MISSING_TABLE_CODES.has(prefsResult.error.code)) {
    throw new Error(`user_preferences query failed: ${prefsResult.error.message}`);
  }
  const preferences: UserPreferences | null = prefsResult.error ? null : prefsResult.data;
  const rows: RecUserRow[] = rowsResult.data.map((row) => ({
    ...row,
    rating: row.rating === null ? null : Number(row.rating),
  }));

  const inPool = new Set(pool.map((m) => m.id));
  const missing = rows.map((r) => r.movie_id).filter((id) => !inPool.has(id));
  const userFeatures = await fetchFeatureMovies(getCatalogClient(), missing);
  return { rows, userFeatures, pool, preferences };
}

/** Swaps each result's movie id for its full catalog row (overview, posters). */
async function hydrate(set: RecommendationSet): Promise<RecommendationResponse> {
  const movies = await getMoviesByIds(set.results.map((r) => r.movieId));
  const byId = new Map(movies.map((m) => [m.id, m]));
  const results = set.results.flatMap((r) => {
    const movie = byId.get(r.movieId);
    return movie ? [{ ...r, movie }] : [];
  });
  return {
    ...set,
    results,
    diagnostics: {
      ...set.diagnostics,
      returned: results.length,
      missingFromCatalog: set.results.length - results.length,
    },
  };
}

export async function getForYouRecommendations(
  limit: number = FOR_YOU_LIMIT,
): Promise<RecommendationResponse | null> {
  const inputs = await loadInputs();
  if (!inputs) return null;
  // Ranked deeper than shown; each UTC day shows a different `limit` of them
  // (the #1 pick stays), so the list isn't the same every visit.
  const now = new Date();
  const deep = rankForYou({ ...inputs, now, limit: Math.max(limit, FOR_YOU_ROTATION_DEPTH) });
  return hydrate(rotateForDay(deep, utcDay(now.getTime()), { pinned: FOR_YOU_PINNED, show: limit }));
}

export async function getContextRecommendations(
  context: RecommendContext,
  count: number = RECOMMEND_RESULT_COUNT,
): Promise<RecommendationResponse | null> {
  const inputs = await loadInputs();
  if (!inputs) return null;
  return hydrate(rankForContext({ ...inputs, context, now: new Date(), limit: count }));
}

export type EditablePreferences = {
  preferences: UserPreferences;
  options: PreferenceOptions;
  /** False when migration 0007 hasn't been run: the tab says so instead of failing on save. */
  available: boolean;
};

/** The signed-in user's stated preferences plus what the editor can offer; null when signed out. */
export async function getEditablePreferences(): Promise<EditablePreferences | null> {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const [pool, prefsResult] = await Promise.all([
    getPool(),
    supabase.from("user_preferences").select(PREFERENCE_COLUMNS).maybeSingle(),
  ]);
  const missingTable = prefsResult.error !== null && MISSING_TABLE_CODES.has(prefsResult.error.code);
  if (prefsResult.error && !missingTable) {
    throw new Error(`user_preferences query failed: ${prefsResult.error.message}`);
  }
  return {
    preferences: prefsResult.data ?? EMPTY_PREFERENCES,
    options: preferenceOptions(pool),
    available: !missingTable,
  };
}

/** Upserts the signed-in user's row (RLS: only their own). False when signed out. */
export async function saveUserPreferences(preferences: UserPreferences): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const { error } = await supabase
    .from("user_preferences")
    .upsert(
      { user_id: auth.user.id, ...preferences, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(`user_preferences save failed: ${error.message}`);
  return true;
}

/**
 * Backdrops for Recommend's choice tiles, picked from the cached pool; a new
 * selection each day (UTC). Null if the catalog can't be reached: the tiles
 * then fall back to icons alone.
 */
export async function getRecommendArt(): Promise<RecommendArt | null> {
  try {
    return pickRecommendArt(await getPool(), utcDay(Date.now()));
  } catch (error) {
    console.error("[recommend] tile art unavailable", error);
    return null;
  }
}
