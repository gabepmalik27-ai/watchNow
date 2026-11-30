import {
  EXPERIENCES,
  MIN_RATINGS,
  MIN_RATING_THRESHOLDS,
  MOODS,
  TIMES,
  TIME_RANGES,
  type Experience,
  type MinRating,
  type Mood,
  type TimeOption,
} from "@/lib/recommender/constants";
import type { RecMovie } from "@/types/movie";

/**
 * The backdrop behind each Recommend choice tile: a real catalog movie that
 * fits the option (a well-liked live-action comedy for Funny, a movie under 90
 * minutes for "<90", an 8+ movie for "8+"). The most-voted movie that fits
 * wins. Pure and deterministic: the same pool always gives the same art, and
 * no movie, director or lead actor appears on two tiles.
 */
export type ArtMovie = { id: number; title: string; backdrop_path: string };

export type RecommendArt = {
  mood: Partial<Record<Mood, ArtMovie>>;
  experience: Partial<Record<Experience, ArtMovie>>;
  time: Partial<Record<TimeOption, ArtMovie>>;
  rating: Partial<Record<MinRating, ArtMovie>>;
};

/** Upper bound of each rating tier, so "6+" shows a 6.x movie rather than another 8. */
const RATING_TIER_MAX: Readonly<Record<MinRating, number>> = { "6+": 7, "7+": 8, "8+": 10.01 };

type WithBackdrop = RecMovie & { backdrop_path: string };

/** Best first: most votes, then lowest id. */
function byVotes(a: RecMovie, b: RecMovie): number {
  return (b.vote_count ?? 0) - (a.vote_count ?? 0) || a.id - b.id;
}

/**
 * Which movies can illustrate a mood or experience. Separate from
 * MOOD_PROFILES (which scores) because art has its own job: one well-known,
 * well-liked, clearly-on-theme still per tile, and not a wall of animation.
 */
type ArtRule = {
  /** The movie needs at least one of these genres. */
  anyOf: readonly string[];
  /** ...and none of these. */
  noneOf: readonly string[];
};

/** Mood, experience and time art must be at least this well rated, so tiles show iconic films. */
export const ART_MIN_AVERAGE = 7;

const MOOD_ART: Readonly<Record<Mood, ArtRule>> = {
  Funny: { anyOf: ["Comedy"], noneOf: ["Animation", "Horror", "Drama"] },
  Exciting: { anyOf: ["Action"], noneOf: ["Animation", "Comedy"] },
  Relaxing: { anyOf: ["Animation", "Family"], noneOf: ["Horror", "War", "Thriller"] },
};

const EXPERIENCE_ART: Readonly<Record<Experience, ArtRule>> = {
  Easy: { anyOf: ["Romance", "Comedy"], noneOf: ["Animation", "Horror", "Thriller", "War", "Crime"] },
  Engaging: { anyOf: ["Mystery", "Science Fiction"], noneOf: ["Animation", "Action", "Horror"] },
  Intense: { anyOf: ["Thriller", "War"], noneOf: ["Animation", "Comedy", "Family", "Science Fiction"] },
};

const fitsRule = (movie: RecMovie, rule: ArtRule) =>
  movie.genres.some((g) => rule.anyOf.includes(g)) && !movie.genres.some((g) => rule.noneOf.includes(g));

const wellRated = (movie: RecMovie) => movie.vote_average !== null && movie.vote_average >= ART_MIN_AVERAGE;

export function pickRecommendArt(pool: readonly RecMovie[]): RecommendArt {
  const candidates = pool
    .filter((m): m is WithBackdrop => typeof m.backdrop_path === "string" && m.backdrop_path.length > 0)
    .sort(byVotes);
  const used = new Set<number>();
  // Variety across the page: no director or lead actor twice (else it's all Nolan and Marvel).
  const usedDirectors = new Set<string>();
  const usedLeads = new Set<string>();
  const fresh = (m: RecMovie) =>
    !used.has(m.id) &&
    (m.director === null || !usedDirectors.has(m.director)) &&
    (m.top_cast[0] === undefined || !usedLeads.has(m.top_cast[0]));

  /** The most-voted fresh candidate that passes `accept`. */
  const take = (accept: (m: WithBackdrop) => boolean): ArtMovie | undefined => {
    const movie = candidates.find((m) => fresh(m) && accept(m));
    if (!movie) return undefined;
    used.add(movie.id);
    if (movie.director) usedDirectors.add(movie.director);
    if (movie.top_cast[0]) usedLeads.add(movie.top_cast[0]);
    return { id: movie.id, title: movie.title, backdrop_path: movie.backdrop_path };
  };

  const art: RecommendArt = { mood: {}, experience: {}, time: {}, rating: {} };
  for (const mood of MOODS) art.mood[mood] = take((m) => wellRated(m) && fitsRule(m, MOOD_ART[mood]));
  for (const experience of EXPERIENCES) {
    art.experience[experience] = take((m) => wellRated(m) && fitsRule(m, EXPERIENCE_ART[experience]));
  }
  for (const time of TIMES) {
    const { min, max } = TIME_RANGES[time];
    art.time[time] = take(
      (m) =>
        wellRated(m) &&
        !m.genres.includes("Animation") &&
        m.runtime_min !== null &&
        (min === null || m.runtime_min >= min) &&
        (max === null || m.runtime_min <= max),
    );
  }
  for (const tier of MIN_RATINGS) {
    const min = MIN_RATING_THRESHOLDS[tier].min;
    art.rating[tier] = take(
      (m) => m.vote_average !== null && m.vote_average >= min && m.vote_average < RATING_TIER_MAX[tier],
    );
  }
  return art;
}
