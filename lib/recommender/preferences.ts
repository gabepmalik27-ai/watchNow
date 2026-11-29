import {
  MOVIE_TYPES,
  MOVIE_TYPE_PROFILES,
  STATED_DISLIKE_WEIGHT,
  STATED_LIKE_WEIGHT,
  STATED_MAX_PER_LIST,
  TOP_CAST_COUNT,
  type MovieType,
} from "@/lib/recommender/constants";
import type { TraitType } from "@/lib/recommender/profile";
import type { RecMovie, UserPreferences } from "@/types/movie";

/**
 * Stated preferences turned into trait-level pseudo-observations. Pure: the
 * catalog names come in as movies, nothing is fetched.
 */

export type StatedSource =
  | "disliked genre"
  | "favorite director"
  | "favorite actor"
  | "liked genre"
  | "movie type";

export type StatedTrait = {
  type: TraitType;
  /** The catalog's spelling (keywords lowercase, as movieTraits gives them). */
  value: string;
  /** P: STATED_LIKE_WEIGHT or STATED_DISLIKE_WEIGHT. */
  weight: number;
  source: StatedSource;
  /** The movie type's name for source "movie type", otherwise the value. */
  label: string;
};

export type ResolvedPreferences = {
  traits: StatedTrait[];
  /** Entries that matched nothing in the catalog (shown in ?debug=1). */
  unmatched: string[];
};

/** When two entries name the same trait, the earlier source wins; a dislike always wins. */
const SOURCE_ORDER: readonly StatedSource[] = [
  "disliked genre",
  "favorite director",
  "favorite actor",
  "liked genre",
  "movie type",
];

export const EMPTY_PREFERENCES: UserPreferences = {
  liked_genres: [],
  disliked_genres: [],
  favorite_directors: [],
  favorite_actors: [],
  movie_types: [],
};

/** True when the user stated nothing. */
export function isEmptyPreferences(prefs: UserPreferences | null | undefined): boolean {
  if (!prefs) return true;
  return (
    prefs.liked_genres.length === 0 &&
    prefs.disliked_genres.length === 0 &&
    prefs.favorite_directors.length === 0 &&
    prefs.favorite_actors.length === 0 &&
    prefs.movie_types.length === 0
  );
}

const fold = (name: string) => name.trim().toLowerCase();

/** Lowercase → catalog spelling; the alphabetically first spelling wins a collision. */
function lookup(names: Iterable<string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const name of [...new Set(names)].sort()) {
    const key = fold(name);
    if (key && !map.has(key)) map.set(key, name);
  }
  return map;
}

/** Trimmed, deduplicated (case-insensitively), capped at STATED_MAX_PER_LIST. */
function clean(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const name = raw.trim();
    if (!name || seen.has(fold(name))) continue;
    seen.add(fold(name));
    out.push(name);
    if (out.length >= STATED_MAX_PER_LIST) break;
  }
  return out;
}

const isMovieType = (value: string): value is MovieType =>
  (MOVIE_TYPES as readonly string[]).includes(value);

/**
 * Matches each stated entry to the catalog's names (genres, directors and
 * top-3 cast across `movies`) and returns one trait per (type, value),
 * sorted, so the same preferences always give the same traits.
 */
export function resolvePreferences(
  prefs: UserPreferences | null | undefined,
  movies: readonly RecMovie[],
): ResolvedPreferences {
  if (isEmptyPreferences(prefs) || !prefs) return { traits: [], unmatched: [] };

  const genres = lookup(movies.flatMap((m) => m.genres));
  const directors = lookup(movies.flatMap((m) => (m.director ? [m.director] : [])));
  const actors = lookup(movies.flatMap((m) => m.top_cast.slice(0, TOP_CAST_COUNT)));

  const candidates: StatedTrait[] = [];
  const unmatched: string[] = [];
  const add = (
    names: readonly string[],
    table: Map<string, string>,
    type: TraitType,
    weight: number,
    source: StatedSource,
  ) => {
    for (const name of clean(names)) {
      const value = table.get(fold(name));
      if (value === undefined) unmatched.push(`${source}: ${name}`);
      else candidates.push({ type, value, weight, source, label: value });
    }
  };

  add(prefs.disliked_genres, genres, "genre", STATED_DISLIKE_WEIGHT, "disliked genre");
  add(prefs.favorite_directors, directors, "director", STATED_LIKE_WEIGHT, "favorite director");
  add(prefs.favorite_actors, actors, "cast", STATED_LIKE_WEIGHT, "favorite actor");
  add(prefs.liked_genres, genres, "genre", STATED_LIKE_WEIGHT, "liked genre");

  for (const name of clean(prefs.movie_types)) {
    if (!isMovieType(name)) {
      unmatched.push(`movie type: ${name}`);
      continue;
    }
    const profile = MOVIE_TYPE_PROFILES[name];
    for (const keyword of profile.keywords) {
      candidates.push({ type: "keyword", value: keyword, weight: STATED_LIKE_WEIGHT, source: "movie type", label: name });
    }
    for (const genre of profile.genres) {
      const value = genres.get(fold(genre));
      if (value !== undefined) {
        candidates.push({ type: "genre", value, weight: STATED_LIKE_WEIGHT, source: "movie type", label: name });
      }
    }
  }

  // One trait per (type, value): the highest-priority source wins.
  const byKey = new Map<string, StatedTrait>();
  for (const trait of candidates) {
    const key = `${trait.type}\u0000${trait.value}`;
    const existing = byKey.get(key);
    if (!existing || SOURCE_ORDER.indexOf(trait.source) < SOURCE_ORDER.indexOf(existing.source)) {
      byKey.set(key, trait);
    }
  }
  const traits = [...byKey.values()].sort(
    (a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.value < b.value ? -1 : a.value > b.value ? 1 : 0),
  );
  return { traits, unmatched };
}

/** The stated traits a movie carries (genres, keywords, director, top-3 cast). */
export function statedHits(
  movie: RecMovie,
  traits: readonly StatedTrait[],
): StatedTrait[] {
  if (traits.length === 0) return [];
  const genres = new Set(movie.genres);
  const keywords = new Set(movie.keywords.map((k) => k.toLowerCase()));
  const cast = new Set(movie.top_cast.slice(0, TOP_CAST_COUNT));
  return traits.filter((trait) => {
    switch (trait.type) {
      case "genre":
        return genres.has(trait.value);
      case "keyword":
        return keywords.has(trait.value);
      case "director":
        return movie.director === trait.value;
      case "cast":
        return cast.has(trait.value);
    }
  });
}

/** "You said you like …" for one positive hit. */
export function statedReasonLabel(trait: StatedTrait): string {
  if (trait.source === "movie type" && isMovieType(trait.label)) {
    return MOVIE_TYPE_PROFILES[trait.label].reasonLabel;
  }
  return trait.label;
}
