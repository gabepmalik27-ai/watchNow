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
import { dayHash } from "@/lib/day";
import type { RecMovie } from "@/types/movie";

/**
 * The backdrops behind each Recommend choice tile: real catalog movies that
 * fit the option (well-liked live-action comedies for Funny, movies under 90
 * minutes for "<90", 8+ movies for "8+"). The tile cross-fades between them.
 *
 * Each tile has a deep list of fits (the ART_DEPTH_PER_TILE most-voted), and
 * the day picks which ART_STILLS_PER_TILE of them show, so the art changes
 * daily. Pure and deterministic: the same pool and day always give the same
 * art, and no movie, director or lead actor appears twice anywhere on the page.
 */
export type ArtMovie = { id: number; title: string; backdrop_path: string };

/** Stills a tile shows on a given day, at most; a tile with fewer fitting movies gets fewer. */
export const ART_STILLS_PER_TILE = 4;
/** Fitting movies each tile can draw its daily stills from. */
export const ART_DEPTH_PER_TILE = 12;

/** The day's stills from a tile's deep list: ART_STILLS_PER_TILE of them, in that day's order. */
function stillsForDay(deep: readonly ArtMovie[], day: number): ArtMovie[] {
  return [...deep]
    .sort((a, b) => dayHash(day, a.id) - dayHash(day, b.id) || a.id - b.id)
    .slice(0, ART_STILLS_PER_TILE);
}

export type RecommendArt = {
  mood: Partial<Record<Mood, ArtMovie[]>>;
  experience: Partial<Record<Experience, ArtMovie[]>>;
  time: Partial<Record<TimeOption, ArtMovie[]>>;
  rating: Partial<Record<MinRating, ArtMovie[]>>;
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
  /** When set, the movie also needs one of these TMDB keywords (lowercase). */
  keywords?: readonly string[];
};

/** Mood, experience and time art must be at least this well rated, so tiles show iconic films. */
export const ART_MIN_AVERAGE = 7;

const MOOD_ART: Readonly<Record<Mood, ArtRule>> = {
  Funny: { anyOf: ["Comedy"], noneOf: ["Animation", "Horror", "Drama"] },
  Exciting: { anyOf: ["Action"], noneOf: ["Animation", "Comedy"] },
  Relaxing: { anyOf: ["Animation", "Family"], noneOf: ["Horror", "War", "Thriller"] },
  Romantic: { anyOf: ["Romance"], noneOf: ["Animation", "Horror", "War", "Action"] },
  Scary: { anyOf: ["Horror"], noneOf: ["Animation", "Comedy"] },
  Emotional: {
    anyOf: ["Drama"],
    noneOf: ["Animation", "Action", "Comedy", "Horror", "Science Fiction", "Fantasy", "War", "Crime"],
    keywords: ["tragedy", "grief", "loss of loved one", "terminal illness", "melancholy"],
  },
  Magical: { anyOf: ["Fantasy"], noneOf: ["Animation", "Horror", "Comedy"] },
  Inspired: {
    anyOf: ["History", "Drama", "Music"],
    noneOf: ["Animation", "War", "Horror", "Crime"],
    keywords: ["based on true story", "biography", "sports", "underdog", "inspirational"],
  },
};

const EXPERIENCE_ART: Readonly<Record<Experience, ArtRule>> = {
  Easy: { anyOf: ["Romance", "Comedy"], noneOf: ["Animation", "Horror", "Thriller", "War", "Crime"] },
  Engaging: { anyOf: ["Mystery", "Science Fiction"], noneOf: ["Animation", "Action", "Horror"] },
  Intense: { anyOf: ["Thriller", "War"], noneOf: ["Animation", "Comedy", "Family", "Science Fiction"] },
};

const fitsRule = (movie: RecMovie, rule: ArtRule) =>
  movie.genres.some((g) => rule.anyOf.includes(g)) &&
  !movie.genres.some((g) => rule.noneOf.includes(g)) &&
  (rule.keywords === undefined || movie.keywords.some((k) => rule.keywords?.includes(k.toLowerCase())));

const wellRated = (movie: RecMovie) => movie.vote_average !== null && movie.vote_average >= ART_MIN_AVERAGE;

/** `day` is utcDay(now) from lib/day.ts, passed in so this stays pure. */
export function pickRecommendArt(pool: readonly RecMovie[], day: number): RecommendArt {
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

  type Accept = (m: WithBackdrop) => boolean;
  const timeFits = (time: TimeOption): Accept => {
    const { min, max } = TIME_RANGES[time];
    return (m) =>
      wellRated(m) &&
      !m.genres.includes("Animation") &&
      m.runtime_min !== null &&
      (min === null || m.runtime_min >= min) &&
      (max === null || m.runtime_min <= max);
  };
  const ratingFits = (tier: MinRating): Accept => {
    const min = MIN_RATING_THRESHOLDS[tier].min;
    return (m) => m.vote_average !== null && m.vote_average >= min && m.vote_average < RATING_TIER_MAX[tier];
  };

  // Every tile on the page, in page order, with where its stills go.
  const art: RecommendArt = { mood: {}, experience: {}, time: {}, rating: {} };
  const slots: { stills: ArtMovie[]; accept: Accept }[] = [];
  for (const mood of MOODS) {
    slots.push({ stills: (art.mood[mood] = []), accept: (m) => wellRated(m) && fitsRule(m, MOOD_ART[mood]) });
  }
  for (const experience of EXPERIENCES) {
    slots.push({
      stills: (art.experience[experience] = []),
      accept: (m) => wellRated(m) && fitsRule(m, EXPERIENCE_ART[experience]),
    });
  }
  for (const time of TIMES) slots.push({ stills: (art.time[time] = []), accept: timeFits(time) });
  for (const tier of MIN_RATINGS) slots.push({ stills: (art.rating[tier] = []), accept: ratingFits(tier) });

  // In rounds: every tile gets its best still before any tile gets a second,
  // so one greedy tile can't use up another's best fit.
  for (let round = 0; round < ART_DEPTH_PER_TILE; round++) {
    for (const slot of slots) {
      // A tile that found nothing last round won't find anything now.
      if (slot.stills.length < round) continue;
      const still = take(slot.accept);
      if (still) slot.stills.push(still);
    }
  }
  // Swap each deep list for the day's selection from it (in place: art holds the same arrays).
  for (const slot of slots) slot.stills.splice(0, slot.stills.length, ...stillsForDay(slot.stills, day));
  return art;
}
