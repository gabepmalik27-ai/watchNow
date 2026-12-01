import { describe, expect, it } from "vitest";
import { rankForYou, rankForYouPage } from "../index";
import { FOR_YOU_ROTATION_DEPTH } from "../constants";
import { movie, NOW } from "./fixtures";

const DAY = 20_000;
const PAGE = 20;
const pool = Array.from({ length: 95 }, (_, i) =>
  movie(i + 1, {
    popularity: 100 - i,
    vote_count: 9000 - i * 10,
    genres: [i % 2 ? "Comedy" : "Drama"],
    director: `D${i}`,
  }),
);
const page = (n: number, day = DAY) =>
  rankForYouPage({ pool, rows: [], userFeatures: [], now: NOW, day, page: n, pageSize: PAGE });
const ids = (n: number, day = DAY) => page(n, day).results.map((r) => r.movieId);

describe("rankForYouPage", () => {
  it("page 0 is today's slice of the top picks", () => {
    const deep = rankForYou({ pool, rows: [], userFeatures: [], now: NOW, limit: FOR_YOU_ROTATION_DEPTH });
    const deepIds = deep.results.map((r) => r.movieId);
    const first = ids(0);
    expect(first).toHaveLength(PAGE);
    expect(first[0]).toBe(deepIds[0]);
    for (const id of first) expect(deepIds).toContain(id);
  });

  it("pages run through the whole pool once, then stop", () => {
    const seen: number[] = [];
    let n = 0;
    for (;;) {
      const p = page(n);
      seen.push(...p.results.map((r) => r.movieId));
      if (!p.hasMore) break;
      n += 1;
    }
    expect(n).toBe(Math.ceil(pool.length / PAGE) - 1);
    expect(new Set(seen).size).toBe(pool.length);
    expect(seen).toHaveLength(pool.length);
    expect(page(n + 1).results).toEqual([]);
  });

  it("puts the top picks page 0 skipped today at the start of page 1", () => {
    const deep = rankForYou({ pool, rows: [], userFeatures: [], now: NOW, limit: FOR_YOU_ROTATION_DEPTH });
    const skipped = deep.results.map((r) => r.movieId).filter((id) => !ids(0).includes(id));
    expect(skipped.length).toBeGreaterThan(0);
    const next = ids(1);
    for (const id of skipped.slice(0, PAGE)) expect(next).toContain(id);
  });

  it("later pages are in score order, with a reason each", () => {
    const later = page(2).results;
    const scores = later.map((r) => r.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    for (const r of later) expect(typeof r.reason).toBe("string");
  });

  it("is the same all day", () => {
    expect(ids(1)).toEqual(ids(1));
    expect(ids(0, DAY + 1)).not.toEqual(ids(0));
  });
});
