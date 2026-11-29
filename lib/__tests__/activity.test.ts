import { describe, expect, it } from "vitest";
import {
  activityGroup,
  activityKind,
  formatRelativeTime,
  genreOptions,
  inTimeRange,
  milestoneProgress,
} from "../activity";

const NOW = Date.parse("2026-11-29T21:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("activityKind", () => {
  const base = { movie_id: 1, watched: false, rating: null, on_watchlist: false, not_interested: false };
  it("prefers the rating, then watched, watchlist, not interested", () => {
    expect(activityKind({ ...base, rating: 9, watched: true })).toBe("rated");
    expect(activityKind({ ...base, watched: true })).toBe("watched");
    expect(activityKind({ ...base, on_watchlist: true })).toBe("watchlist");
    expect(activityKind({ ...base, not_interested: true })).toBe("not_interested");
    expect(activityKind(base)).toBeNull();
  });
});

describe("formatRelativeTime", () => {
  it("reads naturally at every scale", () => {
    expect(formatRelativeTime(ago(20_000), NOW)).toBe("just now");
    expect(formatRelativeTime(ago(5 * MIN), NOW)).toBe("5 min ago");
    expect(formatRelativeTime(ago(1 * HOUR), NOW)).toBe("1 hour ago");
    expect(formatRelativeTime(ago(2 * HOUR), NOW)).toBe("2 hours ago");
    expect(formatRelativeTime(ago(30 * HOUR), NOW)).toBe("yesterday");
    expect(formatRelativeTime(ago(3 * DAY), NOW)).toBe("3 days ago");
    expect(formatRelativeTime(ago(15 * DAY), NOW)).toBe("2 weeks ago");
    expect(formatRelativeTime(ago(95 * DAY), NOW)).toBe("3 months ago");
    expect(formatRelativeTime(ago(400 * DAY), NOW)).toBe("1 year ago");
  });

  it("treats a slightly-future clock as just now", () => {
    expect(formatRelativeTime(new Date(NOW + 5000).toISOString(), NOW)).toBe("just now");
  });
});

describe("inTimeRange", () => {
  it("filters by the chosen range", () => {
    expect(inTimeRange(ago(400 * DAY), "all", NOW)).toBe(true);
    expect(inTimeRange(ago(400 * DAY), "year", NOW)).toBe(false);
    expect(inTimeRange(ago(200 * DAY), "year", NOW)).toBe(true);
    expect(inTimeRange(ago(40 * DAY), "recent", NOW)).toBe(false);
    expect(inTimeRange(ago(10 * DAY), "recent", NOW)).toBe(true);
  });

  it("shows unknown times only under All time", () => {
    expect(inTimeRange(undefined, "all", NOW)).toBe(true);
    expect(inTimeRange(undefined, "recent", NOW)).toBe(false);
  });
});

describe("activityGroup", () => {
  it("buckets by age", () => {
    expect(activityGroup(ago(2 * HOUR), NOW)).toBe("Today");
    expect(activityGroup(ago(3 * DAY), NOW)).toBe("This week");
    expect(activityGroup(ago(20 * DAY), NOW)).toBe("This month");
    expect(activityGroup(ago(90 * DAY), NOW)).toBe("Earlier");
    expect(activityGroup(undefined, NOW)).toBe("Earlier");
  });
});

describe("milestoneProgress", () => {
  it("measures progress toward the next milestone from zero", () => {
    expect(milestoneProgress(0)).toEqual({ from: 0, to: 1, fraction: 0 });
    expect(milestoneProgress(5)).toEqual({ from: 5, to: 10, fraction: 0.5 });
    expect(milestoneProgress(10)).toEqual({ from: 10, to: 25, fraction: 0.4 });
    expect(milestoneProgress(150)).toEqual({ from: 100, to: null, fraction: 1 });
  });
});

describe("genreOptions", () => {
  it("lists genres by how many movies carry them", () => {
    expect(
      genreOptions([
        { genres: ["Drama", "Crime"] },
        { genres: ["Drama"] },
        { genres: ["Action", "Drama", "Drama"] },
        { genres: [] },
      ]),
    ).toEqual([
      { genre: "Drama", count: 3 },
      { genre: "Action", count: 1 },
      { genre: "Crime", count: 1 },
    ]);
  });
});
