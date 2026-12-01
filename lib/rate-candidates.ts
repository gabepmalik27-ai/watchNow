import type { UserMovie } from "@/types/movie";

/**
 * Whether Rate should ask "have you seen this?" about a movie: not watched,
 * not dismissed, not already on the watchlist. Pure, so client code can
 * filter with it as the user's rows change.
 */
export function isRateCandidate(userMovie: UserMovie | undefined): boolean {
  return !userMovie || (!userMovie.watched && !userMovie.not_interested && !userMovie.on_watchlist);
}
