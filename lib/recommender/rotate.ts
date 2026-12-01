import { dayHash } from "@/lib/day";
import type { RecommendationSet } from "./index";

type RotateOptions = {
  /** The top results that always stay (in place). */
  pinned: number;
  /** How many results to return. */
  show: number;
};

/**
 * A daily slice of a deeper ranked list, so the personal rows aren't the
 * same every visit. The top `pinned` results always stay. The rest of the
 * slots go to the deeper results with the lowest (day, movie id) hash, and are
 * kept in score order, so the strongest picks still come first. Pure and
 * deterministic: the same list and day always give the same slice.
 */
export function rotateForDay(set: RecommendationSet, day: number, { pinned, show }: RotateOptions): RecommendationSet {
  const depth = set.results.length;
  if (depth <= show) return set;
  const kept = new Set(set.results.slice(0, pinned).map((r) => r.movieId));
  const drawn = set.results
    .slice(pinned)
    .map((r) => r.movieId)
    .sort((a, b) => dayHash(day, a) - dayHash(day, b) || a - b)
    .slice(0, Math.max(0, show - pinned));
  for (const id of drawn) kept.add(id);
  const results = set.results.filter((r) => kept.has(r.movieId));
  return {
    ...set,
    results,
    diagnostics: { ...set.diagnostics, requested: show, returned: results.length, rotation: { depth, day } },
  };
}
