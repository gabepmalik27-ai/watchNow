import { describe, expect, it } from "vitest";
import { genreForQuery } from "../genre-words";

const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy",
  "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "TV Movie", "Thriller", "War", "Western",
];

describe("genreForQuery", () => {
  it("maps everyday words to genres", () => {
    expect(genreForQuery("animated", GENRES)).toBe("Animation");
    expect(genreForQuery("Anime", GENRES)).toBe("Animation");
    expect(genreForQuery("sci-fi", GENRES)).toBe("Science Fiction");
    expect(genreForQuery("scary", GENRES)).toBe("Horror");
    expect(genreForQuery("rom-com", GENRES)).toBe("Romance");
  });

  it("matches genre names, plurals and a trailing 'movies' or 'films'", () => {
    expect(genreForQuery("comedy", GENRES)).toBe("Comedy");
    expect(genreForQuery("comedies", GENRES)).toBe("Comedy");
    expect(genreForQuery("Thrillers", GENRES)).toBe("Thriller");
    expect(genreForQuery("horror movies", GENRES)).toBe("Horror");
    expect(genreForQuery("science fiction films", GENRES)).toBe("Science Fiction");
    expect(genreForQuery("tv movie", GENRES)).toBe("TV Movie");
  });

  it("doesn't treat a prefix as a genre, so title searches stay title searches", () => {
    expect(genreForQuery("anim", GENRES)).toBeNull();
    expect(genreForQuery("west", GENRES)).toBeNull();
  });

  it("returns null for titles and people", () => {
    expect(genreForQuery("inception", GENRES)).toBeNull();
    expect(genreForQuery("christopher nolan", GENRES)).toBeNull();
    expect(genreForQuery("", GENRES)).toBeNull();
  });

  it("ignores a synonym whose genre isn't in the catalog", () => {
    expect(genreForQuery("animated", ["Drama"])).toBeNull();
  });
});
