import {
  CONTEXT_HITS_FOR_FULL_MATCH,
  CONTEXT_PENALTY_PER_GENRE,
  DISCOVERY_MAX,
  EXPERIENCE_PROFILES,
  MIN_RATING_THRESHOLDS,
  MOOD_PROFILES,
  MOODS,
  TIMES,
  TIME_RANGES,
  type ContextProfile,
  type Experience,
  type MinRating,
  type Mood,
  type TimeOption,
} from "@/lib/recommender/constants";
import { clamp } from "@/lib/recommender/features";
import type { RecMovie } from "@/types/movie";

/** What the Recommend page sends. Null = not chosen. */
export type RecommendContext = {
  /**
   * Moods to blend (each counts equally); a single mood (the older form)
   * still works. Null or [] = none.
   */
  mood: Mood | readonly Mood[] | null;
  experience: Experience | null;
  /**
   * Runtime bands; a movie passes if it fits any of them. A single band (the
   * older form) still works. Null or [] = any length.
   */
  time: TimeOption | readonly TimeOption[] | null;
  /** 0 = Safe Pick … 100 = Surprise Me. */
  discovery: number;
  /** Minimum TMDB audience rating; null or omitted = any. */
  minRating?: MinRating | null;
};

/** The chosen moods, each once, in MOODS order. */
export function moodOptions(mood: RecommendContext["mood"]): Mood[] {
  if (mood === null) return [];
  const chosen = new Set<Mood>(typeof mood === "string" ? [mood] : mood);
  return MOODS.filter((option) => chosen.has(option));
}

/** The chosen runtime bands, each once, in TIMES order (shortest first). */
export function timeOptions(time: RecommendContext["time"]): TimeOption[] {
  if (time === null) return [];
  const chosen = new Set<TimeOption>(typeof time === "string" ? [time] : time);
  return TIMES.filter((option) => chosen.has(option));
}

/**
 * Hard runtime filter: the runtime fits at least one chosen band. With any
 * band chosen, a null runtime never passes.
 */
export function passesTimeFilter(runtime: number | null, time: RecommendContext["time"]): boolean {
  const options = timeOptions(time);
  if (options.length === 0) return true;
  if (runtime === null) return false;
  return options.some((option) => {
    const { min, max } = TIME_RANGES[option];
    return (min === null || runtime >= min) && (max === null || runtime <= max);
  });
}

/**
 * "Under 90 min", or for several bands one label per run of neighbouring
 * bands ("Up to 120 min", "90+ min", "Under 90 min or 2+ hours"). Null when
 * none is chosen.
 */
export function timeLabel(time: RecommendContext["time"]): string | null {
  const options = timeOptions(time);
  if (options.length === 0) return null;
  // Runs of bands that touch, by their place in TIMES.
  const runs: TimeOption[][] = [];
  for (const option of options) {
    const last = runs.at(-1);
    const previous = last?.at(-1);
    if (last && previous && TIMES.indexOf(option) === TIMES.indexOf(previous) + 1) last.push(option);
    else runs.push([option]);
  }
  return runs
    .map((run) => {
      if (run.length === 1) return TIME_RANGES[run[0]].label;
      const min = TIME_RANGES[run[0]].min;
      const max = TIME_RANGES[run[run.length - 1]].max;
      if (min === null && max === null) return "Any length";
      if (min === null) return `Up to ${max} min`;
      if (max === null) return `${min}+ min`;
      return `${min}–${max} min`;
    })
    .join(" or ");
}

/**
 * Hard minimum-rating filter on TMDB's vote_average (0–10, the number shown
 * on cards). With a minimum chosen, a movie with no audience rating (null,
 * 0, or no votes) never passes.
 */
export function passesRatingFilter(
  voteAverage: number | null,
  voteCount: number | null,
  minRating: MinRating | null | undefined,
): boolean {
  if (!minRating) return true;
  if (voteAverage === null || voteAverage <= 0 || voteCount === 0) return false;
  return voteAverage >= MIN_RATING_THRESHOLDS[minRating].min;
}

/**
 * The chosen dimensions, in a fixed order: the moods (blended into one
 * dimension) and the experience. Empty dimensions are left out.
 */
function selectedDimensions(context: RecommendContext): ContextProfile[][] {
  const moods = moodOptions(context.mood).map((mood) => MOOD_PROFILES[mood]);
  const experience = context.experience ? [EXPERIENCE_PROFILES[context.experience]] : [];
  return [moods, experience].filter((profiles) => profiles.length > 0);
}

/** True when the context feature applies (a mood or an experience is chosen). */
export function hasContextSelection(context: RecommendContext): boolean {
  return selectedDimensions(context).length > 0;
}

/**
 * Per profile p (a mood or an experience):
 *   hits_p  = |genres ∩ S_p| + (1 if any keyword of p matches)
 *   match_p = min(1, hits_p / CONTEXT_HITS_FOR_FULL_MATCH)
 * Several moods blend into one mood dimension: match_mood = mean_p match_p,
 * so Romantic + Funny favours movies that are both, and the experience keeps
 * its half however many moods are chosen.
 * contextMatch = clamp(mean_d match_d − 0.5 · |genres ∩ penalized|, 0, 1),
 * where a genre one mood penalizes isn't penalized if another chosen mood
 * asks for it (Scary + Funny still allows horror-comedies).
 */
export function contextMatch(movie: RecMovie, context: RecommendContext): number {
  const dimensions = selectedDimensions(context);
  if (dimensions.length === 0) return 0;
  const genres = new Set(movie.genres);
  const keywords = new Set(movie.keywords.map((k) => k.toLowerCase()));

  const profileMatch = (profile: ContextProfile) => {
    const genreHits = profile.genres.filter((g) => genres.has(g)).length;
    const keywordHit = profile.keywords.some((k) => keywords.has(k)) ? 1 : 0;
    return Math.min(1, (genreHits + keywordHit) / CONTEXT_HITS_FOR_FULL_MATCH);
  };
  const mean = (values: number[]) => values.reduce((total, v) => total + v, 0) / values.length;
  const meanMatch = mean(dimensions.map((profiles) => mean(profiles.map(profileMatch))));

  const wantedByMoods = new Set(moodOptions(context.mood).flatMap((mood) => MOOD_PROFILES[mood].genres));
  const penalized = new Set(
    dimensions.flat().flatMap((profile) => profile.penalize).filter((g) => !wantedByMoods.has(g)),
  );
  const penaltyHits = [...penalized].filter((g) => genres.has(g)).length;

  return clamp(meanMatch - CONTEXT_PENALTY_PER_GENRE * penaltyHits, 0, 1);
}

/** Discovery 0 (Safe Pick) → target 1 (most popular); 100 (Surprise Me) → 0. */
export function rarityTargetFromDiscovery(discovery: number): number {
  return 1 - clamp(discovery, 0, DISCOVERY_MAX) / DISCOVERY_MAX;
}

/** "Under 90 min · Rated 7+ · Romantic + Funny", using only the chosen parts. */
export function contextLabel(context: RecommendContext): string {
  return [
    timeLabel(context.time),
    context.minRating ? MIN_RATING_THRESHOLDS[context.minRating].label : null,
    moodOptions(context.mood).join(" + "),
    context.experience,
  ]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}
