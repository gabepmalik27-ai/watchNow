import { describe, expect, it } from "vitest";
import {
  ART_DEPTH_PER_TILE,
  ART_STILLS_PER_TILE,
  pickRecommendArt,
  type RecommendArt,
} from "../recommend-art";
import type { RecMovie } from "@/types/movie";

function movie(id: number, overrides: Partial<RecMovie>): RecMovie {
  return {
    id,
    title: `Movie ${id}`,
    genres: [],
    keywords: [],
    director: null,
    top_cast: [],
    vote_average: 7.5,
    vote_count: 1000,
    popularity: null,
    runtime_min: 100,
    poster_path: null,
    backdrop_path: `/b${id}.jpg`,
    release_year: 2000,
    ...overrides,
  };
}

const DAY = 20_000;
const ids = (stills: readonly { id: number }[] | undefined) => (stills ?? []).map((a) => a.id);

/** Every still on the page, all tiles. */
function allIds(art: RecommendArt): number[] {
  return [art.mood, art.experience, art.time, art.rating].flatMap((group) =>
    Object.values(group).flatMap((stills) => (stills ?? []).map((a) => a.id)),
  );
}

describe("pickRecommendArt", () => {
  it("only uses well-rated movies that fit the option's rule", () => {
    const art = pickRecommendArt(
      [
        movie(1, { genres: ["Comedy", "Animation"], vote_count: 9000 }),
        movie(2, { genres: ["Comedy"], vote_count: 8000, vote_average: 6.5 }),
        movie(3, { genres: ["Comedy"], vote_count: 500, runtime_min: null }),
      ],
      DAY,
    );
    // 1 is animated (excluded from Funny), 2 is below ART_MIN_AVERAGE.
    expect(ids(art.mood.Funny)).toEqual([3]);
  });

  it("uses each director and lead actor once", () => {
    const art = pickRecommendArt(
      [
        movie(1, { genres: ["Comedy"], director: "Nolan", vote_count: 900 }),
        movie(2, { genres: ["Action"], director: "Nolan", vote_count: 800 }),
        movie(3, { genres: ["Action"], top_cast: ["RDJ"], vote_count: 700 }),
        movie(4, { genres: ["Action"], top_cast: ["RDJ"], vote_count: 600 }),
      ],
      DAY,
    );
    expect(ids(art.mood.Funny)).toEqual([1]);
    expect(ids(art.mood.Exciting)).toEqual([3]);
    expect(allIds(art)).not.toContain(2);
    expect(allIds(art)).not.toContain(4);
  });

  it("never uses a movie twice and ignores movies without a backdrop", () => {
    const pool = [
      movie(1, { genres: ["Comedy", "Family"], vote_count: 9000, backdrop_path: null }),
      ...Array.from({ length: 300 }, (_, i) =>
        movie(i + 10, {
          genres: ["Comedy", "Action", "Drama", "Thriller"],
          vote_average: 6 + (i % 3),
          runtime_min: 80 + (i % 3) * 30,
        }),
      ),
    ];
    for (const day of [DAY, DAY + 1, DAY + 2]) {
      const all = allIds(pickRecommendArt(pool, day));
      expect(all.length).toBeGreaterThan(3);
      expect(all).not.toContain(1);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("matches runtime bands and rating tiers", () => {
    const art = pickRecommendArt(
      [
        movie(1, { runtime_min: 85, vote_average: 7.4 }),
        movie(2, { runtime_min: 150, vote_average: 8.6 }),
        movie(3, { runtime_min: 105, vote_average: 7.2 }),
        movie(4, { runtime_min: 110, vote_average: 6.1 }),
        movie(5, { runtime_min: 95, vote_average: 8.2 }),
        movie(6, { runtime_min: 100, vote_average: 7.9 }),
      ],
      DAY,
    );
    expect(ids(art.time["<90"])).toEqual([1]);
    expect(ids(art.time["2+ hours"])).toEqual([2]);
    expect(ids(art.time["90–120"])).toEqual([3]);
    expect(ids(art.rating["6+"])).toEqual([4]);
    expect(ids(art.rating["8+"])).toEqual([5]);
    expect(ids(art.rating["7+"])).toEqual([6]);
  });

  it("needs one of the rule's keywords when it lists some (Emotional)", () => {
    const art = pickRecommendArt(
      [
        movie(1, { genres: ["Drama"], keywords: [], vote_count: 9000 }),
        movie(2, { genres: ["Drama"], keywords: ["Grief"], vote_count: 100 }),
      ],
      DAY,
    );
    expect(ids(art.mood.Emotional)).toEqual([2]);
  });

  it("leaves an option empty when nothing fits", () => {
    expect(pickRecommendArt([], DAY).mood.Funny).toEqual([]);
  });

  it("gives every tile its first pick before any tile gets a second", () => {
    // Funny wants comedies; Easy wants romance or comedy. Only two comedies,
    // so Funny's second pick must not take Easy's only fit.
    const art = pickRecommendArt(
      [
        movie(1, { genres: ["Comedy"], vote_count: 900, runtime_min: null, vote_average: 8.5 }),
        movie(2, { genres: ["Comedy"], vote_count: 800, runtime_min: null, vote_average: 8.5 }),
      ],
      DAY,
    );
    expect(ids(art.mood.Funny)).toEqual([1]);
    expect(ids(art.experience.Easy)).toEqual([2]);
  });

  describe("daily selection", () => {
    // No runtime (so no time tile) and rated 7.5: these fit Funny, Easy and 7+ only.
    const comedies = Array.from({ length: 40 }, (_, i) =>
      movie(i + 1, {
        genres: ["Comedy"],
        vote_count: 1000 - i,
        director: `D${i}`,
        top_cast: [`A${i}`],
        runtime_min: null,
        vote_average: 7.5,
      }),
    );
    const deepFunny = (day: number) => ids(pickRecommendArt(comedies, day).mood.Funny);

    it("shows ART_STILLS_PER_TILE stills a day, drawn from the top of the deep list", () => {
      const stills = deepFunny(DAY);
      expect(stills).toHaveLength(ART_STILLS_PER_TILE);
      // Each round Funny picks first, then Easy and 7+ take one each, so
      // Funny's deep list is ids 1, 4, 7, … (ART_DEPTH_PER_TILE of them).
      const deep = Array.from({ length: ART_DEPTH_PER_TILE }, (_, i) => 1 + i * 3);
      for (const id of stills) expect(deep).toContain(id);
    });

    it("is the same all day and changes from day to day", () => {
      expect(deepFunny(DAY)).toEqual(deepFunny(DAY));
      const week = Array.from({ length: 7 }, (_, i) => deepFunny(DAY + i).join(","));
      expect(new Set(week).size).toBeGreaterThan(1);
    });
  });

});
