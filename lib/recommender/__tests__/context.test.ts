import { describe, expect, it } from "vitest";
import {
  contextLabel,
  contextMatch,
  hasContextSelection,
  passesTimeFilter,
  rarityTargetFromDiscovery,
  timeLabel,
  timeOptions,
  type RecommendContext,
} from "@/lib/recommender/context";
import { movie } from "./fixtures";

const none: RecommendContext = { mood: null, experience: null, time: null, discovery: 50 };

describe("passesTimeFilter (hard filter)", () => {
  it("<90 keeps ≤ 90 only", () => {
    expect(passesTimeFilter(90, "<90")).toBe(true);
    expect(passesTimeFilter(91, "<90")).toBe(false);
  });

  it("90–120 is inclusive on both ends", () => {
    expect(passesTimeFilter(89, "90–120")).toBe(false);
    expect(passesTimeFilter(90, "90–120")).toBe(true);
    expect(passesTimeFilter(120, "90–120")).toBe(true);
    expect(passesTimeFilter(121, "90–120")).toBe(false);
  });

  it("2+ hours keeps ≥ 120", () => {
    expect(passesTimeFilter(119, "2+ hours")).toBe(false);
    expect(passesTimeFilter(120, "2+ hours")).toBe(true);
  });

  it("excludes null runtimes only when a time is chosen", () => {
    expect(passesTimeFilter(null, "<90")).toBe(false);
    expect(passesTimeFilter(null, null)).toBe(true);
    expect(passesTimeFilter(300, null)).toBe(true);
  });
});

describe("several runtime bands", () => {
  it("passes a runtime that fits any chosen band", () => {
    const shortOrStandard = ["<90", "90–120"] as const;
    expect(passesTimeFilter(75, shortOrStandard)).toBe(true);
    expect(passesTimeFilter(110, shortOrStandard)).toBe(true);
    expect(passesTimeFilter(121, shortOrStandard)).toBe(false);
    expect(passesTimeFilter(null, shortOrStandard)).toBe(false);

    const shortOrLong = ["<90", "2+ hours"] as const;
    expect(passesTimeFilter(80, shortOrLong)).toBe(true);
    expect(passesTimeFilter(105, shortOrLong)).toBe(false);
    expect(passesTimeFilter(150, shortOrLong)).toBe(true);
  });

  it("treats an empty list as any length", () => {
    expect(passesTimeFilter(300, [])).toBe(true);
    expect(passesTimeFilter(null, [])).toBe(true);
  });

  it("orders and dedupes the bands", () => {
    expect(timeOptions(["2+ hours", "<90", "<90"])).toEqual(["<90", "2+ hours"]);
    expect(timeOptions("90–120")).toEqual(["90–120"]);
    expect(timeOptions(null)).toEqual([]);
  });

  it("labels runs of neighbouring bands as one range", () => {
    expect(timeLabel(["<90"])).toBe("Under 90 min");
    expect(timeLabel(["<90", "90–120"])).toBe("Up to 120 min");
    expect(timeLabel(["90–120", "2+ hours"])).toBe("90+ min");
    expect(timeLabel(["<90", "2+ hours"])).toBe("Under 90 min or 2+ hours");
    expect(timeLabel(["<90", "90–120", "2+ hours"])).toBe("Any length");
    expect(timeLabel([])).toBeNull();
  });
});

describe("contextMatch", () => {
  it("is 0 with nothing selected", () => {
    expect(hasContextSelection(none)).toBe(false);
    expect(contextMatch(movie(1, { genres: ["Comedy"] }), none)).toBe(0);
  });

  it("caps each dimension at 2 hits", () => {
    const funny: RecommendContext = { ...none, mood: "Funny" };
    expect(contextMatch(movie(1, { genres: ["Comedy"] }), funny)).toBe(0.5);
    expect(contextMatch(movie(1, { genres: ["Comedy", "Family"] }), funny)).toBe(1);
    expect(contextMatch(movie(1, { genres: ["Comedy", "Family", "Animation"] }), funny)).toBe(1);
    expect(contextMatch(movie(1, { genres: ["Comedy"], keywords: ["Parody"] }), funny)).toBe(1);
  });

  it("averages mood and experience", () => {
    const ctx: RecommendContext = { ...none, mood: "Funny", experience: "Engaging" };
    // Funny: Comedy → 0.5; Engaging: Drama + Mystery → 1
    expect(contextMatch(movie(1, { genres: ["Comedy", "Drama", "Mystery"] }), ctx)).toBe(0.75);
  });

  it("scores the newer moods on genre plus a tone keyword", () => {
    const romantic: RecommendContext = { ...none, mood: "Romantic" };
    expect(contextMatch(movie(1, { genres: ["Romance"] }), romantic)).toBe(0.5);
    expect(contextMatch(movie(1, { genres: ["Romance"], keywords: ["Romantic"] }), romantic)).toBe(1);
    expect(contextMatch(movie(1, { genres: ["Romance", "Horror"] }), romantic)).toBe(0);

    const emotional: RecommendContext = { ...none, mood: "Emotional" };
    expect(contextMatch(movie(1, { genres: ["Drama"], keywords: ["grief"] }), emotional)).toBe(1);

    const scary: RecommendContext = { ...none, mood: "Scary" };
    expect(contextMatch(movie(1, { genres: ["Horror"], keywords: ["ghost"] }), scary)).toBe(1);
    expect(contextMatch(movie(1, { genres: ["Horror", "Comedy"] }), scary)).toBe(0);
  });

  it("blends several moods into one dimension", () => {
    const romcom: RecommendContext = { ...none, mood: ["Romantic", "Funny"] };
    // Romantic: Romance + "romantic" → 1; Funny: Comedy + Family → 1
    expect(
      contextMatch(movie(1, { genres: ["Romance", "Comedy", "Family"], keywords: ["romantic"] }), romcom),
    ).toBe(1);
    // A pure romance matches only half the blend.
    expect(contextMatch(movie(1, { genres: ["Romance"], keywords: ["romantic"] }), romcom)).toBe(0.5);
    // One mood in a list scores the same as the single form.
    const m = movie(1, { genres: ["Comedy"] });
    expect(contextMatch(m, { ...none, mood: ["Funny"] })).toBe(contextMatch(m, { ...none, mood: "Funny" }));
  });

  it("keeps the experience at half however many moods are chosen", () => {
    const ctx: RecommendContext = { ...none, mood: ["Funny", "Exciting"], experience: "Engaging" };
    // Moods: Funny 0.5 (Comedy), Exciting 0 → 0.25; Engaging: Drama + Mystery → 1
    expect(contextMatch(movie(1, { genres: ["Comedy", "Drama", "Mystery"] }), ctx)).toBe(0.625);
  });

  it("doesn't penalize a genre another chosen mood asks for", () => {
    const horrorComedy = movie(1, { genres: ["Horror", "Comedy"], keywords: ["zombie"] });
    expect(contextMatch(horrorComedy, { ...none, mood: "Scary" })).toBe(0.5);
    // Scary: Horror + zombie → 1; Funny: Comedy → 0.5; Comedy no longer penalized
    expect(contextMatch(horrorComedy, { ...none, mood: ["Scary", "Funny"] })).toBe(0.75);
  });

  it("subtracts 0.5 per penalized genre, clamped at 0", () => {
    const relaxing: RecommendContext = { ...none, mood: "Relaxing" };
    expect(contextMatch(movie(1, { genres: ["Comedy", "Family", "Thriller"] }), relaxing)).toBe(0.5);
    expect(contextMatch(movie(1, { genres: ["Comedy", "Horror", "War"] }), relaxing)).toBe(0);
  });
});

describe("rarityTargetFromDiscovery", () => {
  it("Safe Pick targets popular, Surprise Me targets niche", () => {
    expect(rarityTargetFromDiscovery(0)).toBe(1);
    expect(rarityTargetFromDiscovery(100)).toBe(0);
    expect(rarityTargetFromDiscovery(50)).toBe(0.5);
    expect(rarityTargetFromDiscovery(150)).toBe(0);
  });
});

describe("contextLabel", () => {
  it("joins the chosen parts", () => {
    expect(contextLabel({ ...none, time: "<90", mood: "Funny" })).toBe("Under 90 min · Funny");
    expect(contextLabel({ ...none, experience: "Intense" })).toBe("Intense");
    expect(contextLabel({ ...none, time: ["<90", "90–120"], mood: "Magical" })).toBe("Up to 120 min · Magical");
    expect(contextLabel({ ...none, mood: ["Funny", "Romantic"] })).toBe("Funny + Romantic");
    expect(contextLabel({ ...none, mood: [] })).toBe("");
  });
});
