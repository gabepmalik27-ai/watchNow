/**
 * For You → Preferences: what the user's own movies say about their taste
 * (runtime, era, mainstream vs. niche, directors, actors). Learned from what
 * they rated or watched; nothing here is saved. Pure, no React.
 */

import type { CatalogMovie, UserMovie } from "@/types/movie";

/** A rating at or above this counts as "liked" for directors and actors. */
export const LIKED_AT = 7;

export type Bucket = { key: string; label: string; count: number };

/** Movies the user rated or watched, paired with their catalog rows. */
export type SeenMovie = { userMovie: UserMovie; movie: CatalogMovie };

const RUNTIME_BUCKETS = [
  { key: "short", label: "Under 90 min", test: (m: number) => m < 90 },
  { key: "medium", label: "90–120 min", test: (m: number) => m >= 90 && m <= 120 },
  { key: "long", label: "2+ hours", test: (m: number) => m > 120 },
] as const;

/** How many seen movies fall in each runtime bucket (unknown runtimes skipped). */
export function runtimeBuckets(seen: readonly SeenMovie[]): Bucket[] {
  return RUNTIME_BUCKETS.map((b) => ({
    key: b.key,
    label: b.label,
    count: seen.filter(({ movie }) => movie.runtime_min !== null && b.test(movie.runtime_min)).length,
  }));
}

/** Seen movies per decade, oldest first, only decades with at least one movie. */
export function decadeBuckets(seen: readonly SeenMovie[]): Bucket[] {
  const counts = new Map<number, number>();
  for (const { movie } of seen) {
    if (movie.release_year === null) continue;
    const decade = Math.floor(movie.release_year / 10) * 10;
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => a - b)
    .map(([decade, count]) => ({ key: String(decade), label: `${decade}s`, count }));
}

/** The bucket with the most movies (first wins a tie), or null when all are empty. */
export function topBucket(buckets: readonly Bucket[]): Bucket | null {
  return buckets.reduce<Bucket | null>((best, b) => (b.count > 0 && (!best || b.count > best.count) ? b : best), null);
}

/** Vote counts at the two ends of the mainstream scale (log-scaled between). */
const NICHE_VOTES = 300;
const BLOCKBUSTER_VOTES = 20_000;

/**
 * Where the user sits from hidden gems (0) to blockbusters (1): the median
 * vote count of what they've seen, on a log scale. Null with nothing to go on.
 */
export function mainstreamScore(seen: readonly SeenMovie[]): number | null {
  const votes = seen
    .map(({ movie }) => movie.vote_count)
    .filter((v): v is number => v !== null && v > 0)
    .sort((a, b) => a - b);
  if (votes.length === 0) return null;
  const mid = Math.floor(votes.length / 2);
  const median = votes.length % 2 === 1 ? votes[mid] : Math.sqrt(votes[mid - 1] * votes[mid]);
  const t = (Math.log(median) - Math.log(NICHE_VOTES)) / (Math.log(BLOCKBUSTER_VOTES) - Math.log(NICHE_VOTES));
  return Math.max(0, Math.min(1, t));
}

export function mainstreamLabel(score: number): string {
  if (score >= 0.75) return "Blockbuster fan";
  if (score >= 0.45) return "Crowd-pleaser with range";
  if (score >= 0.2) return "Off the beaten path";
  return "Hidden-gem hunter";
}

export type PersonStat = { name: string; count: number; average: number | null };

/**
 * People (directors, or the top-3 billed cast) across movies the user liked:
 * rated ≥ LIKED_AT, or watched without a rating. Ranked by how many such
 * movies, then by average rating, then name.
 */
export function topPeople(
  seen: readonly SeenMovie[],
  peopleOf: (movie: CatalogMovie) => readonly string[],
  limit = 3,
): PersonStat[] {
  const stats = new Map<string, { count: number; sum: number; rated: number }>();
  for (const { userMovie, movie } of seen) {
    const liked = userMovie.rating !== null ? userMovie.rating >= LIKED_AT : userMovie.watched;
    if (!liked) continue;
    for (const name of new Set(peopleOf(movie))) {
      const s = stats.get(name) ?? { count: 0, sum: 0, rated: 0 };
      s.count += 1;
      if (userMovie.rating !== null) {
        s.sum += userMovie.rating;
        s.rated += 1;
      }
      stats.set(name, s);
    }
  }
  return [...stats]
    .map(([name, s]) => ({ name, count: s.count, average: s.rated > 0 ? s.sum / s.rated : null }))
    .sort((a, b) => b.count - a.count || (b.average ?? 0) - (a.average ?? 0) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export const directorsOf = (movie: CatalogMovie): string[] => (movie.director ? [movie.director] : []);
export const leadCastOf = (movie: CatalogMovie): string[] => movie.top_cast.slice(0, 3);
