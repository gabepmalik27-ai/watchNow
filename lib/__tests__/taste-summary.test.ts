import { describe, expect, it } from "vitest";
import { greetingForHour, tasteSummary } from "../taste-summary";

describe("greetingForHour", () => {
  it("follows the time of day", () => {
    expect(greetingForHour(5)).toBe("Good morning");
    expect(greetingForHour(11)).toBe("Good morning");
    expect(greetingForHour(12)).toBe("Good afternoon");
    expect(greetingForHour(16)).toBe("Good afternoon");
    expect(greetingForHour(17)).toBe("Good evening");
    expect(greetingForHour(2)).toBe("Good evening");
  });
});

describe("tasteSummary", () => {
  const base = { topRatedGenres: [], mostWatchedGenres: [], ratedCount: 0, averageRating: 0 };

  it("invites a new user to rate", () => {
    expect(tasteSummary(base)).toBe("Rate a few movies you've seen and we'll learn your taste.");
  });

  it("names the two best-rated genres and the rating tendency", () => {
    expect(
      tasteSummary({ ...base, topRatedGenres: ["Drama", "Science Fiction", "Action"], ratedCount: 5, averageRating: 8.6 }),
    ).toBe("You're a Drama and Sci-Fi fan who rates generously.");
    expect(tasteSummary({ ...base, topRatedGenres: ["Horror"], ratedCount: 4, averageRating: 4.2 })).toBe(
      "You're a Horror fan with high standards.",
    );
    expect(tasteSummary({ ...base, topRatedGenres: ["Comedy"], ratedCount: 4, averageRating: 6.1 })).toBe(
      "You're a Comedy fan with balanced taste.",
    );
  });

  it("falls back to most-watched genres", () => {
    expect(tasteSummary({ ...base, mostWatchedGenres: ["Action", "Adventure"] })).toBe(
      "You're an Action and Adventure fan.",
    );
  });
});
