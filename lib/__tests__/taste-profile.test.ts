import { describe, expect, it } from "vitest";
import {
  decadeBuckets,
  directorsOf,
  leadCastOf,
  mainstreamLabel,
  mainstreamScore,
  runtimeBuckets,
  topBucket,
  topPeople,
  type SeenMovie,
} from "../taste-profile";
import type { CatalogMovie } from "@/types/movie";

function seen(
  id: number,
  overrides: Partial<CatalogMovie>,
  user: { rating?: number | null; watched?: boolean } = {},
): SeenMovie {
  return {
    userMovie: {
      movie_id: id,
      watched: user.watched ?? true,
      rating: user.rating ?? null,
      on_watchlist: false,
      not_interested: false,
    },
    movie: {
      id,
      title: `Movie ${id}`,
      overview: null,
      release_year: 2010,
      runtime_min: 100,
      vote_average: 7,
      vote_count: 5000,
      poster_path: null,
      backdrop_path: null,
      genres: [],
      director: null,
      top_cast: [],
      ...overrides,
    },
  };
}

describe("runtime and era", () => {
  const movies = [
    seen(1, { runtime_min: 85, release_year: 1994 }),
    seen(2, { runtime_min: 150, release_year: 2014 }),
    seen(3, { runtime_min: 169, release_year: 2019 }),
    seen(4, { runtime_min: null, release_year: null }),
  ];

  it("counts runtimes and finds the usual one", () => {
    expect(runtimeBuckets(movies).map((b) => b.count)).toEqual([1, 0, 2]);
    expect(topBucket(runtimeBuckets(movies))?.label).toBe("2+ hours");
  });

  it("groups by decade, oldest first", () => {
    expect(decadeBuckets(movies)).toEqual([
      { key: "1990", label: "1990s", count: 1 },
      { key: "2010", label: "2010s", count: 2 },
    ]);
    expect(topBucket([])).toBeNull();
  });
});

describe("mainstreamScore", () => {
  it("places blockbuster viewers near 1 and niche viewers near 0", () => {
    expect(mainstreamScore([seen(1, { vote_count: 30000 }), seen(2, { vote_count: 25000 })])).toBe(1);
    expect(mainstreamScore([seen(1, { vote_count: 100 })])).toBe(0);
    expect(mainstreamScore([seen(1, { vote_count: null })])).toBeNull();
    expect(mainstreamLabel(0.9)).toBe("Blockbuster fan");
    expect(mainstreamLabel(0.1)).toBe("Hidden-gem hunter");
  });
});

describe("topPeople", () => {
  const movies = [
    seen(1, { director: "Christopher Nolan", top_cast: ["A", "B", "C", "D"] }, { rating: 9 }),
    seen(2, { director: "Christopher Nolan", top_cast: ["A"] }, { rating: 8 }),
    seen(3, { director: "Denis Villeneuve", top_cast: ["D"] }, { rating: 10 }),
    seen(4, { director: "Michael Bay", top_cast: ["A"] }, { rating: 3 }),
    seen(5, { director: "Greta Gerwig" }, { watched: true }),
  ];

  it("ranks people across liked movies", () => {
    expect(topPeople(movies, directorsOf)).toEqual([
      { name: "Christopher Nolan", count: 2, average: 8.5 },
      { name: "Denis Villeneuve", count: 1, average: 10 },
      { name: "Greta Gerwig", count: 1, average: null },
    ]);
  });

  it("only counts the top 3 billed cast, and skips disliked movies", () => {
    const cast = topPeople(movies, leadCastOf, 5);
    expect(cast[0].name).toBe("A");
    // A: movies 1 and 2 (movie 4 was rated 3, not liked).
    expect(cast.find((p) => p.name === "A")?.count).toBe(2);
    // D: only movie 3; in movie 1 D is billed 4th, outside the top 3.
    expect(cast.find((p) => p.name === "D")?.count).toBe(1);
  });
});
