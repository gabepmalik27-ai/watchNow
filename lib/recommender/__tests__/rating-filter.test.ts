import { describe, expect, it } from "vitest";
import { rankForContext } from "@/lib/recommender";
import { contextLabel, passesRatingFilter, type RecommendContext } from "@/lib/recommender/context";
import { INTERSTELLAR, NOW, THE_MARTIAN, TRANSFORMERS, movie, rated } from "./fixtures";

describe("passesRatingFilter", () => {
  it("keeps everything when no minimum is chosen", () => {
    expect(passesRatingFilter(null, null, null)).toBe(true);
    expect(passesRatingFilter(3.1, 900, undefined)).toBe(true);
  });

  it("is inclusive at the threshold", () => {
    expect(passesRatingFilter(8.0, 5000, "8+")).toBe(true);
    expect(passesRatingFilter(7.99, 5000, "8+")).toBe(false);
    expect(passesRatingFilter(7.0, 5000, "7+")).toBe(true);
    expect(passesRatingFilter(6.4, 5000, "7+")).toBe(false);
    expect(passesRatingFilter(6.4, 5000, "6+")).toBe(true);
  });

  it("drops movies with no audience rating once a minimum is chosen", () => {
    expect(passesRatingFilter(null, 5000, "6+")).toBe(false);
    expect(passesRatingFilter(0, 0, "6+")).toBe(false);
    expect(passesRatingFilter(9, 0, "6+")).toBe(false);
  });
});

describe("rankForContext with a minimum rating", () => {
  // vote_average 5.0, 5.5, … 9.5 across the pool, with a known runtime.
  const pool = [
    INTERSTELLAR,
    THE_MARTIAN,
    TRANSFORMERS,
    ...Array.from({ length: 60 }, (_, i) =>
      movie(2000 + i, {
        genres: i % 2 === 0 ? ["Comedy"] : ["Thriller"],
        vote_average: 5 + (i % 10) * 0.5,
        runtime_min: i % 3 === 0 ? 80 : 110,
        director: `Director ${i % 20}`,
      }),
    ),
    movie(3000, { vote_average: null, vote_count: 0, genres: ["Comedy"] }),
  ];
  const rows = [rated(INTERSTELLAR.id, 10), rated(THE_MARTIAN.id, 9), rated(TRANSFORMERS.id, 2)];
  const base = { pool, rows, userFeatures: [], now: NOW, limit: 30 };
  const context = (overrides: Partial<RecommendContext>): RecommendContext => ({
    mood: null,
    experience: null,
    time: null,
    discovery: 50,
    ...overrides,
  });
  const avg = (id: number) => pool.find((m) => m.id === id)?.vote_average ?? null;

  it("returns only movies at or above the minimum, and counts the rest", () => {
    const any = rankForContext({ ...base, context: context({}) });
    const eight = rankForContext({ ...base, context: context({ minRating: "8+" }) });
    expect(any.results.some((r) => (avg(r.movieId) ?? 0) < 8)).toBe(true);
    expect(eight.results.length).toBeGreaterThan(0);
    for (const r of eight.results) expect(avg(r.movieId)).toBeGreaterThanOrEqual(8);
    // 4 of every 10 synthetic movies are 8.0+ (8.0, 8.5, 9.0, 9.5); the
    // unrated one and the other 6 of every 10 are removed.
    expect(eight.diagnostics.removedByRatingFilter).toBe(60 - 24 + 1);
    expect(any.diagnostics.removedByRatingFilter).toBe(0);
  });

  it("applies after the time filter, and the two counts don't overlap", () => {
    const set = rankForContext({ ...base, context: context({ time: "<90", minRating: "7+" }) });
    const short = pool.filter((m) => m.runtime_min !== null && m.runtime_min <= 90);
    const kept = short.filter((m) => (m.vote_average ?? 0) >= 7);
    expect(set.diagnostics.removedByRatingFilter).toBe(short.length - kept.length);
    for (const r of set.results) {
      const m = pool.find((p) => p.id === r.movieId);
      expect(m?.runtime_min).toBeLessThanOrEqual(90);
      expect(m?.vote_average).toBeGreaterThanOrEqual(7);
    }
  });

  it("shows up in the context reason", () => {
    expect(contextLabel(context({ time: "<90", minRating: "7+", mood: "Funny" }))).toBe(
      "Under 90 min · Rated 7+ · Funny",
    );
    const set = rankForContext({ ...base, context: context({ minRating: "7+", mood: "Funny" }) });
    expect(set.results.some((r) => r.reason === "Rated 7+ · Funny")).toBe(true);
  });
});
