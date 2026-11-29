/**
 * Copy for the For You header: a time-of-day greeting and a one-line
 * description of the user's taste. Pure, no React.
 */

import { RATING_GENEROUS_AT, RATING_TOUGH_AT } from "@/lib/rating-scale";

/** "Good morning" 5–11, "Good afternoon" 12–16, "Good evening" otherwise. */
export function greetingForHour(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Short names so the sentence stays one line. */
const GENRE_SHORT: Readonly<Record<string, string>> = {
  "Science Fiction": "Sci-Fi",
  "TV Movie": "TV movie",
};

const shortGenre = (genre: string) => GENRE_SHORT[genre] ?? genre;

/** "A", "A and B", "A, B and C". */
function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export type TasteSummaryInput = {
  /** Genres by the user's average rating, best first (profile-stats topGenresByRating). */
  topRatedGenres: readonly string[];
  /** Genres by watch count, most first (profile-stats genresByWatchCount). */
  mostWatchedGenres: readonly string[];
  ratedCount: number;
  averageRating: number;
};

/**
 * "You're a Drama and Sci-Fi fan who rates generously." Uses the
 * best-rated genres when there are any, else the most-watched ones. Returns
 * an invitation to rate when there's nothing to describe yet.
 */
export function tasteSummary({
  topRatedGenres,
  mostWatchedGenres,
  ratedCount,
  averageRating,
}: TasteSummaryInput): string {
  const genres = (topRatedGenres.length > 0 ? topRatedGenres : mostWatchedGenres).slice(0, 2).map(shortGenre);
  if (genres.length === 0) {
    return ratedCount === 0
      ? "Rate a few movies you've seen and we'll learn your taste."
      : "Keep rating and your taste profile will take shape here.";
  }
  const tendency =
    ratedCount === 0
      ? ""
      : averageRating >= RATING_GENEROUS_AT
        ? " who rates generously"
        : averageRating <= RATING_TOUGH_AT
          ? " with high standards"
          : " with balanced taste";
  const phrase = joinWords(genres);
  const article = /^[AEIOU]/i.test(phrase) ? "an" : "a";
  return `You're ${article} ${phrase} fan${tendency}.`;
}
