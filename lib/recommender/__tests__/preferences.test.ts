import { describe, expect, it } from "vitest";
import { rankForContext, rankForYou } from "@/lib/recommender";
import { STATED_LIKE_WEIGHT, STATED_PSEUDO_COUNT } from "@/lib/recommender/constants";
import { EMPTY_PREFERENCES, resolvePreferences } from "@/lib/recommender/preferences";
import { buildProfile } from "@/lib/recommender/profile";
import type { UserPreferences } from "@/types/movie";
import {
  FIXTURE_POOL_MEAN,
  INTERSTELLAR,
  NOW,
  THE_MARTIAN,
  TRANSFORMERS,
  byId,
  flatPercentile,
  movie,
  rated,
} from "./fixtures";

/** Same synthetic pool shape as rank.test.ts, plus named people to favorite. */
const GENRE_SETS = [
  ["Science Fiction", "Adventure"],
  ["Comedy", "Family"],
  ["Horror", "Thriller"],
  ["Drama", "Romance"],
  ["Animation", "Comedy"],
  ["Action", "Thriller"],
];
const KEYWORD_SETS = [["space", "astronaut"], ["parody"], ["serial killer"], ["love"], ["friendship"], ["heist"]];
const pool = [
  INTERSTELLAR,
  THE_MARTIAN,
  TRANSFORMERS,
  ...Array.from({ length: 120 }, (_, i) =>
    movie(1000 + i, {
      genres: GENRE_SETS[i % 6],
      keywords: KEYWORD_SETS[i % 6],
      runtime_min: 70 + ((i * 13) % 100),
      popularity: 1 + ((i * 37) % 200),
      vote_average: 5.5 + ((i * 7) % 30) / 10,
      vote_count: 500 + ((i * 101) % 20000),
      director: `Director ${i % 15}`,
      top_cast: [`Actor ${i % 11}`, `Actor ${(i + 3) % 11}`],
    }),
  ),
];
const base = { pool, userFeatures: [], now: NOW };
const sciFiRows = [rated(INTERSTELLAR.id, 10), rated(THE_MARTIAN.id, 9), rated(TRANSFORMERS.id, 2)];
const prefs = (overrides: Partial<UserPreferences>): UserPreferences => ({ ...EMPTY_PREFERENCES, ...overrides });

/** Index into GENRE_SETS for a synthetic movie. */
const genreSet = (id: number) => (id - 1000) % 6;

describe("stated preferences", () => {
  it("change nothing when empty or missing (identical output to before)", () => {
    for (const rows of [[], sciFiRows]) {
      const without = rankForYou({ ...base, rows, limit: 20 });
      const withNull = rankForYou({ ...base, rows, limit: 20, preferences: null });
      const withEmpty = rankForYou({ ...base, rows, limit: 20, preferences: EMPTY_PREFERENCES });
      expect(withNull).toEqual(without);
      expect(withEmpty).toEqual(without);
      expect(without.preferences).toBeNull();
    }
    const context = { mood: "Funny" as const, experience: null, time: null, discovery: 50 };
    expect(rankForContext({ ...base, rows: sciFiRows, limit: 10, context, preferences: EMPTY_PREFERENCES })).toEqual(
      rankForContext({ ...base, rows: sciFiRows, limit: 10, context }),
    );
  });

  it("personalize a brand-new user from a liked genre alone", () => {
    const set = rankForYou({ ...base, rows: [], limit: 10, preferences: prefs({ liked_genres: ["science fiction"] }) });
    expect(set.coldStart).toBe(false);
    expect(set.preferences?.preferencesOnly).toBe(true);
    // Only the genre feature has a stated signal; keyword and people are dropped.
    expect(set.preferences?.droppedFeatures).toEqual(["keyword", "people"]);
    expect(set.results[0].breakdown.weights.keyword).toBe(0);
    expect(set.results[0].breakdown.weights.genre).toBeGreaterThan(0);
    // Every top-10 result is sci-fi, and says why.
    for (const r of set.results) {
      const m = pool.find((p) => p.id === r.movieId);
      expect(m?.genres).toContain("Science Fiction");
      expect(r.reason).toBe("You said you like Science Fiction");
    }
  });

  it("let a stated preference fade as real ratings of that trait pile up", () => {
    const sciFi = pool.filter((m) => m.genres.includes("Science Fiction")).slice(0, 12);
    const features = byId(pool);
    const traits = resolvePreferences(prefs({ liked_genres: ["Science Fiction"] }), pool).traits;
    const statedPart = (n: number) => {
      const rows = sciFi.slice(0, n).map((m) => rated(m.id, 10));
      const profile = buildProfile(rows, features, flatPercentile, NOW, FIXTURE_POOL_MEAN, traits);
      return profile.stated[0];
    };
    // New user: A = 2·2 / (0 + 2 + 2) = 1.
    expect(statedPart(0).affinity).toBeCloseTo((STATED_PSEUDO_COUNT * STATED_LIKE_WEIGHT) / 4, 10);
    expect(statedPart(0).statedPart).toBeCloseTo(1, 10);
    const parts = [0, 3, 6, 10].map((n) => statedPart(n).statedPart);
    for (let i = 1; i < parts.length; i++) expect(parts[i]).toBeLessThan(parts[i - 1]);
    expect(statedPart(10).observed).toBe(10);
    expect(statedPart(10).statedPart).toBeCloseTo(4 / 14, 10);
  });

  it("push a disliked genre down, even for an established user", () => {
    const horror = (ids: number[]) => ids.filter((id) => genreSet(id) === 2).length;
    const before = rankForYou({ ...base, rows: sciFiRows, limit: 30 }).results.map((r) => r.movieId);
    const after = rankForYou({ ...base, rows: sciFiRows, limit: 30, preferences: prefs({ disliked_genres: ["Horror"] }) });
    expect(horror(after.results.map((r) => r.movieId))).toBeLessThan(horror(before));
    expect(after.preferences?.traits[0]).toMatchObject({ source: "disliked genre", value: "Horror", weight: -2 });
  });

  it("favor a favorite director and actor, with a 'You said you like' reason", () => {
    const set = rankForYou({
      ...base,
      rows: sciFiRows,
      limit: 20,
      preferences: prefs({ favorite_directors: ["director 4"], favorite_actors: ["Actor 7"] }),
    });
    const byDirector = set.results.filter((r) => r.reason === "You said you like Director 4");
    // The For You director cap still applies: at most 2.
    expect(byDirector.length).toBe(2);
    expect(set.results.some((r) => r.reason === "You said you like Actor 7")).toBe(true);
    // Director 4 has no rated film, so its whole affinity is the stated part: 2·2 / (0 + 2 + 2).
    const director = set.preferences?.traits.find((t) => t.source === "favorite director");
    expect(director).toMatchObject({ value: "Director 4", observed: 0, affinity: 1, statedPart: 1 });
    expect(byDirector[0].breakdown.raw.people).toBeGreaterThan(0);
  });

  it("turn a movie type into liked keywords", () => {
    const set = rankForYou({ ...base, rows: [], limit: 10, preferences: prefs({ movie_types: ["Heist & crime"] }) });
    expect(set.preferences?.traits.every((t) => t.type === "keyword" && t.label === "Heist & crime")).toBe(true);
    expect(set.results[0].reason).toBe("You said you like heist and crime movies");
    expect(genreSet(set.results[0].movieId)).toBe(5); // the "heist" keyword set
  });

  it("report names the catalog doesn't know instead of failing", () => {
    const set = rankForYou({
      ...base,
      rows: [],
      limit: 5,
      preferences: prefs({ favorite_directors: ["Nobody Real"], movie_types: ["Westerns"] }),
    });
    expect(set.preferences?.unmatched).toEqual(["favorite director: Nobody Real", "movie type: Westerns"]);
    // Nothing matched, so it falls back to cold start.
    expect(set.coldStart).toBe(true);
    expect(set.results[0].reason).toBe("Popular and highly rated");
  });

  it("let a dislike win when the same genre is also liked, and stay deterministic", () => {
    const p = prefs({ liked_genres: ["Comedy", "Horror"], disliked_genres: ["horror"], movie_types: ["Animated"] });
    const resolved = resolvePreferences(p, pool).traits;
    expect(resolved.find((t) => t.value === "Horror")?.weight).toBe(-2);
    // Liked "Animation" via the movie type keeps the type as its label.
    expect(resolved.find((t) => t.value === "Animation")?.source).toBe("movie type");
    const shuffled = [...pool].reverse();
    expect(rankForYou({ ...base, pool: shuffled, rows: sciFiRows, limit: 15, preferences: p })).toEqual(
      rankForYou({ ...base, rows: sciFiRows, limit: 15, preferences: p }),
    );
  });

  it("feed liked genres into the calibration target, but skip calibration without a history", () => {
    const liked = prefs({ liked_genres: ["Comedy"] });
    expect(rankForYou({ ...base, rows: [], limit: 10, preferences: liked }).calibration).toBeNull();
    const plain = rankForYou({ ...base, rows: sciFiRows, limit: 10 }).calibration;
    const withLiked = rankForYou({ ...base, rows: sciFiRows, limit: 10, preferences: liked }).calibration;
    expect(withLiked?.target.Comedy ?? 0).toBeGreaterThan(plain?.target.Comedy ?? 0);
  });
});
