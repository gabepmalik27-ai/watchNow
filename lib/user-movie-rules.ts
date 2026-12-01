import type { UserMovie } from "@/types/movie";

/**
 * The rules for how one movie's user state changes. Pure, so they can be
 * unit-tested; lib/user-state.tsx applies them and persists the result.
 *
 * The database enforces the one invariant with a CHECK constraint
 * (supabase/migrations/0003_watchlist_invariant.sql): a rated movie is always
 * watched. on_watchlist means two lists (0008):
 * - the watchlist: on_watchlist and not watched (to see for the first time);
 * - the rewatch list: on_watchlist and watched (seen, want to see again).
 * Watching a movie for the first time takes it off the watchlist; a movie
 * that was already watched keeps its rewatch entry until the user removes it.
 *
 * Each function takes the movie's current row (undefined = no row yet) and
 * returns the next row, or null when the action is not allowed / changes nothing.
 */

export function emptyUserMovie(movieId: number): UserMovie {
  return {
    movie_id: movieId,
    watched: false,
    rating: null,
    not_interested: false,
    on_watchlist: false,
  };
}

/**
 * Rating a movie marks it watched. Rating it for the first time (it wasn't
 * watched) takes it off the watchlist; re-rating keeps a rewatch entry.
 */
export function applyRating(row: UserMovie | undefined, movieId: number, rating: number): UserMovie {
  const base = row ?? emptyUserMovie(movieId);
  return { ...base, rating, watched: true, on_watchlist: base.watched && base.on_watchlist };
}

/**
 * Marking watched takes the movie off the watchlist. Un-marking is allowed
 * only while unrated (null): a rating means the movie was watched, so the
 * rating has to be removed first. Un-marking a rewatch entry leaves it on
 * the (first-time) watchlist.
 */
export function applyToggleWatched(row: UserMovie | undefined, movieId: number): UserMovie | null {
  const base = row ?? emptyUserMovie(movieId);
  if (!base.watched) return { ...base, watched: true, on_watchlist: false };
  if (base.rating !== null) return null;
  return { ...base, watched: false };
}

/** Clears the rating; the movie stays watched (and keeps any rewatch entry). Null when it isn't rated. */
export function applyRemoveRating(row: UserMovie | undefined): UserMovie | null {
  if (!row || row.rating === null) return null;
  return { ...row, rating: null, watched: true };
}

/**
 * Flips on_watchlist: the watchlist for an unwatched movie, the rewatch list
 * for a watched one.
 */
export function applyToggleWatchlist(row: UserMovie | undefined, movieId: number): UserMovie {
  const base = row ?? emptyUserMovie(movieId);
  return { ...base, on_watchlist: !base.on_watchlist };
}

/** Flips "not interested". Independent of watched and watchlist, so it never breaks an invariant. */
export function applyToggleNotInterested(row: UserMovie | undefined, movieId: number): UserMovie {
  const base = row ?? emptyUserMovie(movieId);
  return { ...base, not_interested: !base.not_interested };
}

/**
 * Whether a recommendation row should still show this movie: not rated,
 * watched or watchlisted since the server scored the list. Dismissed movies
 * stay, so the card can offer Undo; the server leaves them out of the next list.
 */
export function stillRecommendable(row: UserMovie | undefined): boolean {
  return !row || (row.rating === null && !row.watched && !row.on_watchlist);
}

/** On the watchlist: wants to see it for the first time. */
export function isOnWatchlist(row: UserMovie | undefined): boolean {
  return Boolean(row?.on_watchlist && !row.watched);
}

/** On the rewatch list: has seen it and wants to see it again. */
export function isOnRewatchList(row: UserMovie | undefined): boolean {
  return Boolean(row?.on_watchlist && row.watched);
}

/** Has seen it (rated implies watched). What Settings → "Hide them" hides. */
export function isSeen(row: UserMovie | undefined): boolean {
  return row?.watched ?? false;
}
