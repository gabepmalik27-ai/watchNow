import { describe, expect, it } from "vitest";
import { FOR_YOU_WEIGHTS } from "@/lib/recommender/constants";
import type { RecommendContext } from "@/lib/recommender/context";
import { explain } from "@/lib/recommender/explain";
import { buildProfile } from "@/lib/recommender/profile";
import { effectiveWeights, type ScoredCandidate } from "@/lib/recommender/score";
import {
  INTERSTELLAR,
  FIXTURE_POOL_MEAN,
  NOW,
  THE_MARTIAN,
  TRANSFORMERS,
  byId,
  flatPercentile,
  movie,
  rated,
} from "./fixtures";

const features = byId([INTERSTELLAR, THE_MARTIAN, TRANSFORMERS]);
const profile = buildProfile(
  [rated(INTERSTELLAR.id, 10), rated(THE_MARTIAN.id, 8), rated(TRANSFORMERS.id, 2)],
  features,
  flatPercentile,
  NOW,
  FIXTURE_POOL_MEAN,
);

function scored(
  candidate: ReturnType<typeof movie>,
  contributions: Partial<ScoredCandidate["breakdown"]["contributions"]>,
  coldStart = false,
): ScoredCandidate {
  const zero = { context: 0, keyword: 0, genre: 0, people: 0, quality: 0, rarity: 0 };
  return {
    movie: candidate,
    breakdown: {
      raw: { keyword: 0, genre: 0, people: 0 },
      features: zero,
      weights: effectiveWeights(FOR_YOU_WEIGHTS, { coldStart, hasContext: false }),
      contributions: { ...zero, ...contributions },
      score: 0,
      coldStart,
      popularityPercentile: 0.5,
      rarityTarget: 0.5,
      stated: [],
    },
  };
}

const gravity = movie(49047, {
  title: "Gravity",
  keywords: ["space", "astronaut", "space travel", "survival"],
  genres: ["Science Fiction", "Thriller"],
});

describe("explain", () => {
  it("names the anchor with the most shared liked keywords and its top two", () => {
    const reason = explain(scored(gravity, { keyword: 0.3 }), profile, features, null);
    // Interstellar (w 1.6) and The Martian (w 0.6) both share space/astronaut/space travel;
    // The Martian also shares "survival", so its overlap is larger.
    expect(reason).toMatch(/^Because you loved The Martian: /);
    expect(reason.split(": ")[1].split(", ")).toHaveLength(2);
  });

  it("uses the context label when context outweighs taste", () => {
    const ctx: RecommendContext = { mood: "Exciting", experience: null, time: "<90", discovery: 50 };
    expect(explain(scored(gravity, { context: 0.4, keyword: 0.1 }), profile, features, ctx)).toBe(
      "Under 90 min · Exciting",
    );
    expect(explain(scored(gravity, { context: 0.1, keyword: 0.3 }), profile, features, ctx)).toMatch(
      /^Because you loved/,
    );
  });

  it("says 'Popular and highly rated' during cold start", () => {
    expect(explain(scored(gravity, {}, true), profile, features, null)).toBe("Popular and highly rated");
  });

  it("falls back to a liked genre, then the cold-start text", () => {
    const drama = movie(1, { genres: ["Drama"], keywords: ["family"] });
    // The fixture Interstellar's 10/10 is 3 points above its crowd score
    // (7), but its reputation is exactly average, not below it, so the
    // crowd-gap wording doesn't apply.
    expect(explain(scored(drama, {}), profile, features, null)).toBe(
      "Because you loved Interstellar: Drama",
    );
    const western = movie(2, { genres: ["Western"] });
    expect(explain(scored(western, {}), profile, features, null)).toBe("Popular and highly rated");
  });
});

describe("explain: crowd gap", () => {
  // Pool mean 7.0 is catalog_avg. Huge vote counts make movie_avg = R.
  const cult = movie(500, {
    title: "Hackers",
    vote_average: 6.0, // movie_avg 6.0
    vote_count: 1e12,
    keywords: ["hacker", "computer"],
    genres: ["Crime"],
  });
  const classic = movie(501, {
    title: "Casablanca",
    vote_average: 8.2, // movie_avg 8.2
    vote_count: 1e12,
    keywords: ["world war ii", "nightclub"],
    genres: ["Romance"],
  });
  const crowdFeatures = byId([cult, classic, movie(502), movie(503)]);
  // mu = (10 + 10 + 6 + 6 + 14) / 6 = 7.667
  const crowdProfile = buildProfile(
    [rated(500, 10), rated(501, 10), rated(502, 6), rated(503, 6)],
    crowdFeatures,
    flatPercentile,
    NOW,
    FIXTURE_POOL_MEAN,
  );

  it("says 'higher than most viewers' when the anchor was rated ≥ 2 points above its crowd score", () => {
    const candidate = movie(600, { keywords: ["hacker"], genres: ["Crime"] });
    // 10 − 6.0 = 4 points above the crowd.
    expect(explain(scored(candidate, { keyword: 0.3 }), crowdProfile, crowdFeatures, null)).toBe(
      "You rated Hackers higher than most viewers",
    );
  });

  it("keeps 'Because you loved' for a well-regarded film even when rated ≥ 2 points above the crowd", () => {
    const wellRegarded = movie(510, {
      title: "Toy Story",
      vote_average: 8.0, // movie_avg 8.0: above the 7.0 catalog average
      vote_count: 1e12,
      keywords: ["toy"],
      genres: ["Animation"],
    });
    const f = byId([wellRegarded, movie(511), movie(512)]);
    const p = buildProfile(
      [rated(510, 10), rated(511, 6), rated(512, 6)],
      f,
      flatPercentile,
      NOW,
      FIXTURE_POOL_MEAN,
    );
    // Gap 10 − 8.0 = 2.0, but the reputation is above average.
    expect(explain(scored(movie(610, { keywords: ["toy"] }), { keyword: 0.3 }), p, f, null)).toBe(
      "Because you loved Toy Story: toy",
    );
  });

  it("keeps 'Because you loved' when the anchor's rating is close to its reputation", () => {
    const candidate = movie(601, { keywords: ["nightclub"], genres: ["Romance"] });
    // 10 − 8.2 = 1.8 points: below the 2-point gap.
    expect(explain(scored(candidate, { keyword: 0.3 }), crowdProfile, crowdFeatures, null)).toBe(
      "Because you loved Casablanca: nightclub, Romance",
    );
  });
});
