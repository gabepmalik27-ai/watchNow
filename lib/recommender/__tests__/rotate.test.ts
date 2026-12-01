import { describe, expect, it } from "vitest";
import { rankForYou } from "../index";
import { rotateForDay } from "../rotate";
import { movie, NOW } from "./fixtures";

const DAY = 20_000;
const pool = Array.from({ length: 60 }, (_, i) =>
  movie(i + 1, { popularity: 100 - i, vote_count: 9000 - i * 10, genres: [i % 2 ? "Comedy" : "Drama"] }),
);
const deep = rankForYou({ pool, rows: [], userFeatures: [], now: NOW, limit: 40 });
const ids = (day: number, show = 20, pinned = 1) =>
  rotateForDay(deep, day, { pinned, show }).results.map((r) => r.movieId);

describe("rotateForDay", () => {
  it("returns `show` results drawn from the deep list", () => {
    expect(deep.results).toHaveLength(40);
    const shown = ids(DAY);
    expect(shown).toHaveLength(20);
    const deepIds = deep.results.map((r) => r.movieId);
    for (const id of shown) expect(deepIds).toContain(id);
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("keeps the pinned top result first and the rest in score order", () => {
    const deepIds = deep.results.map((r) => r.movieId);
    const shown = ids(DAY);
    expect(shown[0]).toBe(deepIds[0]);
    const positions = shown.map((id) => deepIds.indexOf(id));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("is the same all day and changes from day to day", () => {
    expect(ids(DAY)).toEqual(ids(DAY));
    const week = new Set(Array.from({ length: 7 }, (_, i) => ids(DAY + i).join(",")));
    expect(week.size).toBeGreaterThan(1);
  });

  it("leaves a list no longer than `show` untouched", () => {
    const short = rankForYou({ pool, rows: [], userFeatures: [], now: NOW, limit: 15 });
    expect(rotateForDay(short, DAY, { pinned: 1, show: 20 })).toBe(short);
  });

  it("records the rotation for ?debug=1", () => {
    const rotated = rotateForDay(deep, DAY, { pinned: 1, show: 20 });
    expect(rotated.diagnostics).toMatchObject({ requested: 20, returned: 20, rotation: { depth: 40, day: DAY } });
  });
});
