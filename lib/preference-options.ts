import { MOVIE_TYPES, STATED_MAX_PER_LIST, TOP_CAST_COUNT } from "@/lib/recommender/constants";
import type { RecMovie, UserPreferences } from "@/types/movie";

/**
 * What the Preferences tab offers: every genre, director and top-billed actor
 * in the recommender's pool, so whatever a user picks is something
 * lib/recommender/preferences.ts can match. Pure; the pool is passed in.
 */
export type PreferenceOptions = {
  /** Alphabetical. */
  genres: string[];
  /** Most pool movies first, then alphabetical. */
  directors: string[];
  /** Most pool movies first (top-3 billed only), then alphabetical. */
  actors: string[];
};

/** Most suggestions sent per person list; enough to autocomplete anyone notable. */
export const PERSON_OPTION_LIMIT = 1500;

function byFrequency(names: Iterable<string>, limit: number): string[] {
  const counts = new Map<string, number>();
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed) counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, limit)
    .map(([name]) => name);
}

export function preferenceOptions(
  movies: readonly RecMovie[],
  personLimit: number = PERSON_OPTION_LIMIT,
): PreferenceOptions {
  const genres = [...new Set(movies.flatMap((m) => m.genres))].sort();
  const directors = byFrequency(movies.flatMap((m) => (m.director ? [m.director] : [])), personLimit);
  const actors = byFrequency(movies.flatMap((m) => m.top_cast.slice(0, TOP_CAST_COUNT)), personLimit);
  return { genres, directors, actors };
}

const LIST_KEYS = [
  "liked_genres",
  "disliked_genres",
  "favorite_directors",
  "favorite_actors",
  "movie_types",
] as const satisfies readonly (keyof UserPreferences)[];

/**
 * Validates a request body into UserPreferences: every list present, strings
 * only, trimmed, deduplicated case-insensitively, capped at
 * STATED_MAX_PER_LIST (the migration's limit). A genre in both liked and
 * disliked counts as disliked. Movie types must be MOVIE_TYPES names (the
 * migration's check). Returns null for anything malformed.
 */
export function parsePreferences(body: unknown): UserPreferences | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;
  const out = {} as UserPreferences;
  for (const key of LIST_KEYS) {
    const value = record[key];
    if (!Array.isArray(value) || !value.every((v): v is string => typeof v === "string")) return null;
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of value) {
      const name = raw.trim().slice(0, 200);
      const folded = name.toLowerCase();
      if (!name || seen.has(folded)) continue;
      seen.add(folded);
      list.push(name);
    }
    if (list.length > STATED_MAX_PER_LIST) return null;
    out[key] = list;
  }
  if (!out.movie_types.every((t) => (MOVIE_TYPES as readonly string[]).includes(t))) return null;
  const disliked = new Set(out.disliked_genres.map((g) => g.toLowerCase()));
  out.liked_genres = out.liked_genres.filter((g) => !disliked.has(g.toLowerCase()));
  return out;
}
