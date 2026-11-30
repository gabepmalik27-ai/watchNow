import { describe, expect, it } from "vitest";
import { parsePreferences, preferenceOptions } from "../preference-options";
import type { RecMovie } from "@/types/movie";

function movie(id: number, overrides: Partial<RecMovie>): RecMovie {
  return {
    id,
    title: `Movie ${id}`,
    genres: [],
    keywords: [],
    director: null,
    top_cast: [],
    vote_average: null,
    vote_count: null,
    popularity: null,
    runtime_min: null,
    poster_path: null,
    backdrop_path: null,
    release_year: null,
    ...overrides,
  };
}

const empty = {
  liked_genres: [],
  disliked_genres: [],
  favorite_directors: [],
  favorite_actors: [],
  movie_types: [],
};

describe("preferenceOptions", () => {
  const pool = [
    movie(1, { genres: ["Horror", "Thriller"], director: "Jordan Peele", top_cast: ["A", "B", "C", "D"] }),
    movie(2, { genres: ["Horror"], director: "Jordan Peele", top_cast: ["B"] }),
    movie(3, { genres: ["Comedy"], director: "Ari Aster", top_cast: ["C"] }),
  ];

  it("lists genres alphabetically, once each", () => {
    expect(preferenceOptions(pool).genres).toEqual(["Comedy", "Horror", "Thriller"]);
  });

  it("ranks people by how many pool movies they're in, then by name", () => {
    const options = preferenceOptions(pool);
    expect(options.directors).toEqual(["Jordan Peele", "Ari Aster"]);
    expect(options.actors).toEqual(["B", "C", "A"]);
  });

  it("only counts the top-3 billed cast, and honors the limit", () => {
    expect(preferenceOptions(pool).actors).not.toContain("D");
    expect(preferenceOptions(pool, 1).actors).toEqual(["B"]);
  });
});

describe("parsePreferences", () => {
  it("trims and deduplicates case-insensitively", () => {
    const parsed = parsePreferences({ ...empty, favorite_actors: [" Toni Collette ", "toni collette", ""] });
    expect(parsed?.favorite_actors).toEqual(["Toni Collette"]);
  });

  it("drops a genre that is both liked and disliked from liked", () => {
    const parsed = parsePreferences({ ...empty, liked_genres: ["Horror", "Comedy"], disliked_genres: ["horror"] });
    expect(parsed?.liked_genres).toEqual(["Comedy"]);
    expect(parsed?.disliked_genres).toEqual(["horror"]);
  });

  it("rejects missing lists, non-strings, unknown movie types and oversized lists", () => {
    expect(parsePreferences(null)).toBeNull();
    expect(parsePreferences({ ...empty, movie_types: undefined })).toBeNull();
    expect(parsePreferences({ ...empty, liked_genres: [1] })).toBeNull();
    expect(parsePreferences({ ...empty, movie_types: ["Westerns"] })).toBeNull();
    const many = Array.from({ length: 21 }, (_, i) => `Person ${i}`);
    expect(parsePreferences({ ...empty, favorite_directors: many })).toBeNull();
  });

  it("accepts known movie types", () => {
    expect(parsePreferences({ ...empty, movie_types: ["Feel-good"] })?.movie_types).toEqual(["Feel-good"]);
  });
});
