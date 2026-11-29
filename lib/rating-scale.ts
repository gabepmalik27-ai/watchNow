/** The user rating scale: integers 1–10, each with a label. Pure, no React. */

export const RATING_MIN = 1;
export const RATING_MAX = 10;
/** Label anchor shown to users; team may revisit. Not used by the recommender (see MU_PRIOR). */
export const RATING_AVERAGE_ANCHOR = 6;

export const RATING_LABELS: Readonly<Record<number, string>> = {
  1: "Awful",
  2: "Very bad",
  3: "Bad",
  4: "Below average",
  5: "Meh",
  6: "Average",
  7: "Good",
  8: "Great",
  9: "Excellent",
  10: "All-time favorite",
};

/** Every valid rating, 1 through 10. */
export const RATING_VALUES: readonly number[] = Array.from(
  { length: RATING_MAX - RATING_MIN + 1 },
  (_, i) => RATING_MIN + i,
);

export function isValidRating(n: number): boolean {
  return Number.isInteger(n) && n >= RATING_MIN && n <= RATING_MAX;
}

/** The label for a valid rating, or "" for anything else. */
export function ratingLabel(n: number): string {
  return RATING_LABELS[n] ?? "";
}

/** "7/10" */
export function formatUserRating(n: number): string {
  return `${n}/${RATING_MAX}`;
}

/** Label for a movie the crowd hasn't scored yet (TMDB reports these as 0.0). */
export const NO_AUDIENCE_RATING = "Not yet rated";

/**
 * True when TMDB has a real crowd score. Brand-new films come back as
 * vote_average 0 with vote_count 0, which would read as "0.0/10".
 */
export function hasAudienceRating(voteAverage: number | null, voteCount?: number | null): boolean {
  return voteAverage !== null && voteAverage > 0 && voteCount !== 0;
}

/**
 * TMDB's vote_average is already 0–10: "7.8/10", or "Not yet rated" when
 * unknown or unscored. Pass vote_count when you have it.
 */
export function formatAudienceRating(voteAverage: number | null, voteCount?: number | null): string {
  return voteAverage !== null && hasAudienceRating(voteAverage, voteCount)
    ? `${voteAverage.toFixed(1)}/${RATING_MAX}`
    : NO_AUDIENCE_RATING;
}

/** An average at or above this reads as generous. */
export const RATING_GENEROUS_AT = 7.0;
/** An average at or below this reads as tough. */
export const RATING_TOUGH_AT = 5.0;

/** How a user's average rating compares with the scale's anchor, in words. */
export function ratingTendency(average: number): string {
  if (average >= RATING_GENEROUS_AT) return "You rate generously";
  if (average <= RATING_TOUGH_AT) return "You rate tough";
  return "Close to average";
}
