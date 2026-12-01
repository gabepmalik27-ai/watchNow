import { describe, expect, it } from "vitest";
import {
  applyRating,
  applyRemoveRating,
  applyToggleNotInterested,
  applyToggleWatched,
  applyToggleWatchlist,
  emptyUserMovie,
  isOnRewatchList,
  isOnWatchlist,
  isSeen,
  stillRecommendable,
} from "@/lib/user-movie-rules";
import type { UserMovie } from "@/types/movie";

const ID = 27205;
const row = (patch: Partial<UserMovie>): UserMovie => ({ ...emptyUserMovie(ID), ...patch });

/** The database CHECK: a rated movie is always watched. */
const ratedInvariant = (m: UserMovie) => !(m.rating !== null && !m.watched);

describe("watching for the first time takes a movie off the watchlist", () => {
  it("rating a watchlisted movie marks it watched and removes it from the watchlist", () => {
    const next = applyRating(row({ on_watchlist: true }), ID, 9);
    expect(next).toMatchObject({ rating: 9, watched: true, on_watchlist: false });
  });

  it("rating a movie with no row creates a watched, rated row", () => {
    expect(applyRating(undefined, ID, 6)).toEqual(row({ rating: 6, watched: true }));
  });

  it("marking a watchlisted movie watched removes it from the watchlist", () => {
    const next = applyToggleWatched(row({ on_watchlist: true }), ID);
    expect(next).toMatchObject({ watched: true, on_watchlist: false });
  });


  it("an unwatched movie toggles on and off the watchlist", () => {
    const on = applyToggleWatchlist(undefined, ID);
    expect(on).toEqual(row({ on_watchlist: true }));
    expect(applyToggleWatchlist(on ?? undefined, ID)).toEqual(row({ on_watchlist: false }));
  });

});

describe("the rewatch list", () => {
  it("a watched or rated movie toggles on and off the rewatch list", () => {
    const on = applyToggleWatchlist(row({ watched: true, rating: 8 }), ID);
    expect(on).toEqual(row({ watched: true, rating: 8, on_watchlist: true }));
    expect(isOnRewatchList(on)).toBe(true);
    expect(isOnWatchlist(on)).toBe(false);
    expect(applyToggleWatchlist(on, ID)).toEqual(row({ watched: true, rating: 8 }));
  });

  it("re-rating keeps the rewatch entry", () => {
    expect(applyRating(row({ watched: true, rating: 6, on_watchlist: true }), ID, 9)).toEqual(
      row({ watched: true, rating: 9, on_watchlist: true }),
    );
  });

  it("removing the rating keeps the rewatch entry", () => {
    expect(applyRemoveRating(row({ watched: true, rating: 6, on_watchlist: true }))).toEqual(
      row({ watched: true, on_watchlist: true }),
    );
  });

  it("un-marking watched turns a rewatch entry into a watchlist entry", () => {
    const next = applyToggleWatched(row({ watched: true, on_watchlist: true }), ID);
    expect(next).toEqual(row({ on_watchlist: true }));
    expect(isOnWatchlist(next ?? undefined)).toBe(true);
  });

  it("the list helpers split on watched", () => {
    expect(isOnWatchlist(row({ on_watchlist: true }))).toBe(true);
    expect(isOnRewatchList(row({ on_watchlist: true }))).toBe(false);
    expect(isOnWatchlist(undefined)).toBe(false);
    expect(isOnRewatchList(undefined)).toBe(false);
  });
});

describe("isSeen", () => {
  it("is watched (rated implies watched)", () => {
    expect(isSeen(undefined)).toBe(false);
    expect(isSeen(row({ on_watchlist: true }))).toBe(false);
    expect(isSeen(row({ watched: true }))).toBe(true);
    expect(isSeen(row({ watched: true, rating: 7 }))).toBe(true);
  });
});

describe("a rated movie is always watched", () => {
  it("un-marking watched on a rated movie is blocked", () => {
    expect(applyToggleWatched(row({ rating: 8, watched: true }), ID)).toBeNull();
  });

  it("an unrated watched movie can still be un-marked", () => {
    expect(applyToggleWatched(row({ watched: true }), ID)).toEqual(row({ watched: false }));
  });

  it("removing a rating clears the rating and keeps the movie watched", () => {
    const before = row({ rating: 7, watched: true, not_interested: false });
    expect(applyRemoveRating(before)).toEqual(row({ rating: null, watched: true }));
  });

  it("removing a rating from an unrated movie changes nothing", () => {
    expect(applyRemoveRating(row({ watched: true }))).toBeNull();
    expect(applyRemoveRating(undefined)).toBeNull();
  });

  it("removing a rating doesn't touch the row it came from, so Undo can restore it", () => {
    const before = row({ rating: 9, watched: true });
    applyRemoveRating(before);
    expect(before).toEqual(row({ rating: 9, watched: true }));
  });
});

describe("the invariant", () => {
  it("every transition from every valid state keeps a rated movie watched", () => {
    const states = [
      undefined,
      row({}),
      row({ on_watchlist: true }),
      row({ watched: true }),
      row({ watched: true, on_watchlist: true }),
      row({ watched: true, rating: 5 }),
      row({ watched: true, rating: 5, on_watchlist: true }),
    ];
    for (const state of states) {
      const results = [
        applyRating(state, ID, 4),
        applyToggleWatched(state, ID),
        applyToggleWatchlist(state, ID),
        applyRemoveRating(state),
        applyToggleNotInterested(state, ID),
      ];
      for (const result of results) {
        if (!result) continue;
        expect(ratedInvariant(result)).toBe(true);
      }
    }
  });
});

describe("not interested", () => {
  it("toggles on and back off (Undo) without touching anything else", () => {
    const on = applyToggleNotInterested(row({ on_watchlist: true }), ID);
    expect(on).toEqual(row({ on_watchlist: true, not_interested: true }));
    expect(applyToggleNotInterested(on, ID)).toEqual(row({ on_watchlist: true }));
  });

  it("creates a row for a movie the user never touched", () => {
    expect(applyToggleNotInterested(undefined, ID)).toEqual(row({ not_interested: true }));
  });
});

describe("stillRecommendable", () => {
  it("keeps untouched and dismissed movies (dismissed ones show Undo)", () => {
    expect(stillRecommendable(undefined)).toBe(true);
    expect(stillRecommendable(row({}))).toBe(true);
    expect(stillRecommendable(row({ not_interested: true }))).toBe(true);
  });

  it("drops a movie once it's rated, watched or watchlisted", () => {
    expect(stillRecommendable(row({ rating: 7, watched: true }))).toBe(false);
    expect(stillRecommendable(row({ watched: true }))).toBe(false);
    expect(stillRecommendable(row({ on_watchlist: true }))).toBe(false);
  });
});
