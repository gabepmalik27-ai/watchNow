import { describe, expect, it } from "vitest";
import { pickRecommendArt } from "../recommend-art";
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

describe("pickRecommendArt", () => {
  it("picks the most-voted well-rated movie that fits the option's rule", () => {
    const art = pickRecommendArt([
      movie(1, { genres: ["Comedy", "Animation"], vote_count: 9000 }),
      movie(2, { genres: ["Comedy"], vote_count: 8000, vote_average: 6.5 }),
      movie(3, { genres: ["Comedy"], vote_count: 500 }),
      movie(4, { genres: ["Comedy"], vote_count: 400 }),
    ]);
    // 1 is animated (excluded from Funny), 2 is below ART_MIN_AVERAGE.
    expect(art.mood.Funny?.id).toBe(3);
  });

  it("uses each director and lead actor once", () => {
    const art = pickRecommendArt([
      movie(1, { genres: ["Comedy"], director: "Nolan", vote_count: 900 }),
      movie(2, { genres: ["Action"], director: "Nolan", vote_count: 800 }),
      movie(3, { genres: ["Action"], top_cast: ["RDJ"], vote_count: 700 }),
      movie(4, { genres: ["Action"], top_cast: ["RDJ"], vote_count: 600 }),
    ]);
    expect(art.mood.Funny?.id).toBe(1);
    expect(art.mood.Exciting?.id).toBe(3);
    expect(Object.values(art.time).map((a) => a?.id)).not.toContain(4);
  });

  it("never uses a movie twice and ignores movies without a backdrop", () => {
    const pool = [
      movie(1, { genres: ["Comedy", "Family"], vote_count: 9000, backdrop_path: null }),
      ...Array.from({ length: 30 }, (_, i) =>
        movie(i + 10, {
          genres: ["Comedy", "Action", "Drama", "Thriller"],
          vote_average: 6 + (i % 3),
          runtime_min: 80 + (i % 3) * 30,
        }),
      ),
    ];
    const art = pickRecommendArt(pool);
    const ids = [art.mood, art.experience, art.time, art.rating].flatMap((group) =>
      Object.values(group).flatMap((a) => (a ? [a.id] : [])),
    );
    expect(ids.length).toBeGreaterThan(3);
    expect(ids).not.toContain(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("matches runtime bands and rating tiers", () => {
    const art = pickRecommendArt([
      movie(1, { runtime_min: 85, vote_average: 7.4 }),
      movie(2, { runtime_min: 150, vote_average: 8.6 }),
      movie(3, { runtime_min: 105, vote_average: 7.2 }),
      movie(4, { runtime_min: 110, vote_average: 6.1 }),
      movie(5, { runtime_min: 95, vote_average: 8.2 }),
      movie(6, { runtime_min: 100, vote_average: 7.9 }),
    ]);
    expect(art.time["<90"]?.id).toBe(1);
    expect(art.time["2+ hours"]?.id).toBe(2);
    expect(art.time["90–120"]?.id).toBe(3);
    expect(art.rating["6+"]?.id).toBe(4);
    expect(art.rating["8+"]?.id).toBe(5);
    expect(art.rating["7+"]?.id).toBe(6);
  });

  it("leaves an option empty when nothing fits", () => {
    expect(pickRecommendArt([]).mood.Funny).toBeUndefined();
  });
});
