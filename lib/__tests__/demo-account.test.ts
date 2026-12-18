import { describe, expect, it } from "vitest";
import { buildDemoUserMovies, DEMO_PREFERENCES } from "@/lib/demo-account";
import { MOVIE_TYPES } from "@/lib/recommender/constants";

const NOW = new Date("2026-12-17T12:00:00.000Z");
const rows = buildDemoUserMovies("guest-id", NOW);

describe("buildDemoUserMovies", () => {
  it("gives every row to the guest, once per movie", () => {
    expect(rows.every((row) => row.user_id === "guest-id")).toBe(true);
    expect(new Set(rows.map((row) => row.movie_id)).size).toBe(rows.length);
  });

  it("uses integer ratings from 1 to 10, and every rated movie is watched", () => {
    const rated = rows.filter((row) => row.rating !== null && row.rating !== undefined);
    expect(rated.length).toBeGreaterThanOrEqual(10);
    for (const row of rated) {
      expect(Number.isInteger(row.rating)).toBe(true);
      expect(row.rating).toBeGreaterThanOrEqual(1);
      expect(row.rating).toBeLessThanOrEqual(10);
      expect(row.watched).toBe(true);
    }
  });

  it("keeps watched-but-unrated and watchlist movies distinct", () => {
    expect(rows.some((row) => row.watched && row.rating === null)).toBe(true);
    const watchlist = rows.filter((row) => row.on_watchlist);
    expect(watchlist.length).toBeGreaterThan(0);
    expect(watchlist.every((row) => !row.watched)).toBe(true);
  });

  it("dates every row in the past, relative to the given now", () => {
    for (const row of rows) {
      expect(Date.parse(row.updated_at as string)).toBeLessThan(NOW.getTime());
    }
    expect(buildDemoUserMovies("guest-id", NOW)).toEqual(rows);
  });
});

describe("DEMO_PREFERENCES", () => {
  it("only uses known movie types and never likes and dislikes the same genre", () => {
    for (const type of DEMO_PREFERENCES.movie_types) {
      expect(MOVIE_TYPES).toContain(type);
    }
    const disliked = new Set(DEMO_PREFERENCES.disliked_genres);
    expect(DEMO_PREFERENCES.liked_genres.some((genre) => disliked.has(genre))).toBe(false);
  });
});
