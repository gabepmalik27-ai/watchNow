/**
 * For You → Activity: what each touched movie's state says, when it changed
 * ("2 hours ago"), which time bucket it falls in, and rating milestones.
 * Pure, no React; "now" is always passed in.
 */

import type { UserMovie } from "@/types/movie";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type ActivityKind = "rated" | "watched" | "watchlist" | "not_interested";

/** The movie's current state as one activity, or null when nothing is set. */
export function activityKind(userMovie: UserMovie): ActivityKind | null {
  if (userMovie.rating !== null) return "rated";
  if (userMovie.watched) return "watched";
  if (userMovie.on_watchlist) return "watchlist";
  if (userMovie.not_interested) return "not_interested";
  return null;
}

/** The time-range dropdown. */
export const TIME_RANGES = [
  { id: "all", label: "All time", days: null },
  { id: "year", label: "Past year", days: 365 },
  { id: "recent", label: "Last 30 days", days: 30 },
] as const;
export type TimeRangeId = (typeof TIME_RANGES)[number]["id"];

/** True when `iso` falls inside the range. Unknown times only show under "All time". */
export function inTimeRange(iso: string | undefined, range: TimeRangeId, now: number): boolean {
  const days = TIME_RANGES.find((r) => r.id === range)?.days ?? null;
  if (days === null) return true;
  if (!iso) return false;
  return now - Date.parse(iso) <= days * DAY;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/** "just now", "5 min ago", "2 hours ago", "yesterday", "3 days ago", "2 weeks ago", "4 months ago", "1 year ago". */
export function formatRelativeTime(iso: string, now: number): string {
  const diff = Math.max(0, now - Date.parse(iso));
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return plural(Math.floor(diff / HOUR), "hour");
  const days = Math.floor(diff / DAY);
  if (days === 1) return "yesterday";
  if (days < 7) return plural(days, "day");
  if (days < 30) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.max(1, Math.floor(days / 30)), "month");
  return plural(Math.floor(days / 365), "year");
}

export type ActivityGroup = "Today" | "This week" | "This month" | "Earlier";

/** Section heading for a timeline entry. Unknown times go under "Earlier". */
export function activityGroup(iso: string | undefined, now: number): ActivityGroup {
  if (!iso) return "Earlier";
  const diff = now - Date.parse(iso);
  if (diff < DAY) return "Today";
  if (diff < 7 * DAY) return "This week";
  if (diff < 30 * DAY) return "This month";
  return "Earlier";
}

/** Rating counts that earn a milestone badge. */
export const RATING_MILESTONES = [1, 5, 10, 25, 50, 100] as const;

/**
 * Progress toward the next rating milestone: `from` is the last one reached
 * (0 before the first), `to` the next (null once every milestone is reached).
 * `fraction` counts from zero (10 of 25 → 0.4), so a ring drawn from it is
 * never empty right after a milestone.
 */
export function milestoneProgress(ratedCount: number): { from: number; to: number | null; fraction: number } {
  const to = RATING_MILESTONES.find((m) => m > ratedCount) ?? null;
  const reached = RATING_MILESTONES.filter((m) => m <= ratedCount);
  const from = reached.length > 0 ? reached[reached.length - 1] : 0;
  if (to === null) return { from, to, fraction: 1 };
  return { from, to, fraction: ratedCount / to };
}

/**
 * The genre dropdown's options: every genre among the given movies, most
 * frequent first (ties alphabetical), with how many movies carry it.
 */
export function genreOptions(movies: readonly { genres: readonly string[] }[]): { genre: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const movie of movies) {
    for (const genre of new Set(movie.genres)) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return [...counts]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));
}
