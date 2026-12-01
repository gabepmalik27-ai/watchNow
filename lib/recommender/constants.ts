/**
 * Every weight, threshold and lookup table the recommender uses. Nothing in
 * lib/recommender/ hardcodes a number; docs/RECOMMENDER.md explains each one.
 */

// ─── Taste profile (profile.ts) ─────────────────────────────────────────────

/**
 * Rating the user's mean is shrunk toward, on the 1–10 scale. Exact double of
 * the old half-star value (3.5), which keeps behavior identical; separate from
 * the user-facing RATING_AVERAGE_ANCHOR (6) in lib/rating-scale.ts, which is
 * only a label.
 */
export const MU_PRIOR = 7;
/** Pseudo-ratings of MU_PRIOR added to the user's mean: mu = (Σr + 7·2) / (n + 2). */
export const MU_PRIOR_COUNT = 2;

/** Base weight of a watched but unrated movie. */
export const WEIGHT_WATCHED_UNRATED = 0.6;
/** Base weight of a movie on the watchlist (and not watched). */
export const WEIGHT_WATCHLIST = 1.0;
/** Base weight of a movie marked "not interested". */
export const WEIGHT_NOT_INTERESTED = -2.0;

/**
 * Each movie's weight is clamped to [−WEIGHT_CLIP, +WEIGHT_CLIP] after the
 * recency decay, before affinities. No single movie can outweigh several
 * others; generous raters' rare 1/10 would otherwise erase a whole genre.
 */
export const WEIGHT_CLIP = 3.0;

/**
 * Whether negative movie weights lower GENRE affinity. Off: a genre's
 * affinity is learned from volume (how much of it the user watches and
 * enjoys), while low ratings teach *which kind* of that genre to avoid
 * through keyword, director and cast affinities. Someone who watches lots
 * of comedies and pans half of them still wants comedies, just not those.
 * A negative-weight movie is left out of genre affinity entirely (sum and
 * count), so it can't dilute the genre either.
 */
export const GENRE_NEGATIVE_LEARNING: boolean = false;

/**
 * Ratings far from a movie's reputation carry more taste information; 0.5
 * keeps loved classics meaningful. A rated movie's base weight is
 * (rating − mu) − SURPRISE_BETA × offset, where offset is the movie's
 * reputation (movie_avg − catalog_avg) relative to the average reputation of
 * everything the user rated. Measuring it against the user's own ratings keeps
 * a fan of acclaimed films from having every love shrunk at once.
 */
export const SURPRISE_BETA = 0.5;

/** A signal loses half its weight every this many days since updated_at. */
export const RECENCY_HALF_LIFE_DAYS = 180;
export const MS_PER_DAY = 86_400_000;

/** Pseudo-count in each affinity denominator: A[t] = Σw / (count + 2). */
export const AFFINITY_PSEUDO_COUNT = 2;
/** A cast member gets this share of a movie's weight (directors and keywords get 1). */
export const CAST_WEIGHT = 0.5;
/** Only the first N billed cast members count. */
export const TOP_CAST_COUNT = 3;
/** pUser when the user has no positively weighted movies. */
export const DEFAULT_RARITY_PREFERENCE = 0.5;

// ─── Stated preferences (preferences.ts) ────────────────────────────────────

/**
 * Each stated preference (a liked or disliked genre, a favorite director or
 * actor, a movie type) counts as this many pseudo-movies in that trait's
 * affinity: A[t] = (Σw + STATED_PSEUDO_COUNT·P) / (count + AFFINITY_PSEUDO_COUNT + STATED_PSEUDO_COUNT).
 * A brand-new user who likes Sci-Fi gets A = 2·2 / 4 = 1.0; after 10 rated
 * sci-fi films the stated part is only 4 / 14 of the total, so behavior wins.
 */
export const STATED_PSEUDO_COUNT = 2;
/** P for a liked genre, favorite director/actor or movie type: like a rating 2 above your baseline. */
export const STATED_LIKE_WEIGHT = 2.0;
/** P for a disliked genre: as strong as "not interested" (WEIGHT_NOT_INTERESTED). */
export const STATED_DISLIKE_WEIGHT = -2.0;
/** Most entries kept per preference list (the migration enforces the same cap). */
export const STATED_MAX_PER_LIST = 20;

export const MOVIE_TYPES = [
  "Feel-good",
  "Mind-bending",
  "True stories",
  "Superhero",
  "Dark comedy",
  "Coming-of-age",
  "Heist & crime",
  "Dystopian",
  "Animated",
  "Book adaptations",
] as const;
export type MovieType = (typeof MOVIE_TYPES)[number];

export type MovieTypeProfile = {
  /** Lowercase TMDB keyword names; each becomes a liked keyword trait. */
  keywords: readonly string[];
  /** Genres that become liked genre traits. */
  genres: readonly string[];
  /** Completes "You said you like …". */
  reasonLabel: string;
};

/** Movie types are bundles of TMDB keywords (and a genre for Animated), like the Mood chips. */
export const MOVIE_TYPE_PROFILES: Readonly<Record<MovieType, MovieTypeProfile>> = {
  "Feel-good": {
    keywords: ["feel-good", "heartwarming", "uplifting", "friendship"],
    genres: [],
    reasonLabel: "feel-good movies",
  },
  "Mind-bending": {
    keywords: ["twist ending", "plot twist", "time travel", "dream", "alternate reality", "time loop", "nonlinear timeline"],
    genres: [],
    reasonLabel: "mind-bending movies",
  },
  "True stories": {
    keywords: ["based on true story", "biography", "historical figure", "based on real person"],
    genres: [],
    reasonLabel: "true stories",
  },
  Superhero: {
    keywords: ["superhero", "based on comic", "superhero team", "super power"],
    genres: [],
    reasonLabel: "superhero movies",
  },
  "Dark comedy": {
    keywords: ["dark comedy", "black comedy", "satire"],
    genres: [],
    reasonLabel: "dark comedies",
  },
  "Coming-of-age": {
    keywords: ["coming of age", "teenager", "high school", "growing up"],
    genres: [],
    reasonLabel: "coming-of-age stories",
  },
  "Heist & crime": {
    keywords: ["heist", "bank robbery", "gangster", "organized crime", "con artist"],
    genres: [],
    reasonLabel: "heist and crime movies",
  },
  Dystopian: {
    keywords: ["dystopia", "post-apocalyptic future", "totalitarian regime", "rebellion"],
    genres: [],
    reasonLabel: "dystopian movies",
  },
  Animated: {
    keywords: [],
    genres: ["Animation"],
    reasonLabel: "animated movies",
  },
  "Book adaptations": {
    keywords: ["based on novel or book", "based on young adult novel"],
    genres: [],
    reasonLabel: "book adaptations",
  },
};

// ─── Candidate features (features.ts) ───────────────────────────────────────

/** m in the Bayesian weighted rating: votes needed before R counts as much as the pool mean. */
export const BAYES_MIN_VOTES = 1000;
/** Weighted rating mapped to quality 0. */
export const QUALITY_FLOOR = 5;
/** Weighted rating mapped to quality 1. */
export const QUALITY_CEIL = 9;

// ─── Scoring (score.ts) ─────────────────────────────────────────────────────

export const FEATURES = ["context", "keyword", "genre", "people", "quality", "rarity"] as const;
export type FeatureName = (typeof FEATURES)[number];
export type WeightSet = Readonly<Record<FeatureName, number>>;

/** Features that need a taste profile; zeroed during cold start. */
export const PERSONAL_FEATURES: readonly FeatureName[] = ["keyword", "genre", "people"];

export const FOR_YOU_WEIGHTS: WeightSet = {
  context: 0,
  keyword: 0.35,
  genre: 0.25,
  people: 0.15,
  quality: 0.15,
  rarity: 0.1,
};

export const RECOMMEND_WEIGHTS: WeightSet = {
  context: 0.4,
  keyword: 0.15,
  genre: 0.12,
  people: 0.08,
  quality: 0.15,
  rarity: 0.1,
};

/**
 * For You / Home while personalization runs on stated preferences alone
 * (fewer than COLD_START_MIN_RATINGS ratings). FOR_YOU_WEIGHTS assume traits
 * learned from many rated movies; here every trait is a single statement,
 * so no feature should dominate: one movie type adds several keywords, and
 * at 0.35 it drowned out a favorite director. Quality rises because,
 * without a history, it's the best guard against weak matches.
 */
export const PREFERENCES_ONLY_FOR_YOU_WEIGHTS: WeightSet = {
  context: 0,
  keyword: 0.2,
  genre: 0.25,
  people: 0.2,
  quality: 0.25,
  rarity: 0.1,
};

/** Recommend while preferences-only: context keeps 0.40; the rest follows the For You split above, × 0.6. */
export const PREFERENCES_ONLY_RECOMMEND_WEIGHTS: WeightSet = {
  context: 0.4,
  keyword: 0.12,
  genre: 0.15,
  people: 0.12,
  quality: 0.15,
  rarity: 0.06,
};

/** Below this many ratings, keyword/genre/people weights are zeroed. */
export const COLD_START_MIN_RATINGS = 3;
/** Below this many ratings, the UI asks the user to rate more. */
export const PERSONALIZE_PROMPT_RATINGS = 5;
/** For You / Home: at most this many results per director. */
export const MAX_PER_DIRECTOR = 2;

// ─── Calibration (calibrate.ts) ──────────────────────────────────────────────

/**
 * For You / Home: how much the final list's genre mix is pulled toward the
 * user's watch history (0 = pure score order, 1 = mix only). 0.5 lets a
 * genre the user watches a lot keep its share even when another genre
 * scores slightly higher.
 */
export const CALIBRATION_LAMBDA_FOR_YOU = 0.5;
/**
 * Recommend: lower than For You because tonight's mood and genre picks
 * should dominate; calibration only keeps the list from collapsing into one genre.
 */
export const CALIBRATION_LAMBDA_RECOMMEND = 0.25;
/**
 * Share of the target mix spread uniformly over every genre in the pool:
 * p = 0.9·p_history + 0.1·uniform. Keeps unwatched genres from being
 * pushed to exactly zero and softens tiny histories.
 */
export const CALIBRATION_SMOOTHING = 0.1;
/**
 * Calibration re-ranks only the top N by score, so it can reorder strong
 * candidates but never promote a weak match into the list.
 */
export const CALIBRATION_CANDIDATES = 100;

// ─── Pool and result sizes ──────────────────────────────────────────────────

/** Candidates: the N most-voted movies. */
export const POOL_SIZE = 2000;
/** PostgREST returns at most 1000 rows per request. */
export const POOL_PAGE_SIZE = 1000;
/** For You and Home's personalized row: how many are shown first, and per page after that. */
export const FOR_YOU_LIMIT = 20;
/**
 * Pages past this aren't served (endless scrolling stops after 1,000). The
 * pool (POOL_SIZE) usually runs out first.
 */
export const FOR_YOU_MAX_PAGE = 50;
/**
 * For You is ranked this deep, and each day shows FOR_YOU_LIMIT of them
 * (rotate.ts), so the list isn't the same every visit.
 */
export const FOR_YOU_ROTATION_DEPTH = 40;
/** The top results that never rotate out: the #1 pick stays put. */
export const FOR_YOU_PINNED = 1;
/** Recommend shows this many results, and "Show more" adds this many more… */
export const RECOMMEND_RESULT_COUNT = 10;
/** …up to this many. */
export const RECOMMEND_MAX_RESULTS = 30;

// ─── Context (context.ts) ───────────────────────────────────────────────────

export const MOODS = [
  "Funny",
  "Exciting",
  "Relaxing",
  "Romantic",
  "Scary",
  "Emotional",
  "Magical",
  "Inspired",
] as const;
export type Mood = (typeof MOODS)[number];
export const EXPERIENCES = ["Easy", "Engaging", "Intense"] as const;
export type Experience = (typeof EXPERIENCES)[number];
export const TIMES = ["<90", "90–120", "2+ hours"] as const;
export type TimeOption = (typeof TIMES)[number];

export type ContextProfile = {
  genres: readonly string[];
  /** Lowercase TMDB keyword names; any match counts as one extra hit. */
  keywords: readonly string[];
  /** Each of these genres on a movie subtracts CONTEXT_PENALTY_PER_GENRE. */
  penalize: readonly string[];
};

export const MOOD_PROFILES: Readonly<Record<Mood, ContextProfile>> = {
  Funny: {
    genres: ["Comedy", "Animation", "Family"],
    keywords: ["parody", "satire", "slapstick comedy", "buddy comedy"],
    penalize: [],
  },
  Exciting: {
    genres: ["Action", "Adventure", "Thriller", "Science Fiction"],
    keywords: ["heist", "car chase", "superhero", "chase"],
    penalize: [],
  },
  Relaxing: {
    genres: ["Comedy", "Family", "Animation", "Romance", "Documentary"],
    keywords: ["feel-good", "friendship", "road trip"],
    penalize: ["Horror", "War", "Thriller"],
  },
  // The keyword lists below lean on TMDB's tone keywords ("romantic",
  // "whimsical", "melancholy", "inspirational"), which most of the pool has.
  Romantic: {
    genres: ["Romance"],
    keywords: ["romantic", "love", "first love", "love triangle", "wedding", "loving"],
    penalize: ["Horror", "War"],
  },
  Scary: {
    genres: ["Horror", "Thriller"],
    keywords: ["supernatural", "haunted house", "ghost", "slasher", "possession", "demon", "zombie", "monster"],
    penalize: ["Family", "Animation", "Comedy"],
  },
  Emotional: {
    genres: ["Drama"],
    keywords: ["tragedy", "grief", "loss of loved one", "terminal illness", "melancholy"],
    penalize: ["Action", "Horror", "Crime"],
  },
  Magical: {
    genres: ["Fantasy"],
    keywords: ["magic", "fairy tale", "dragon", "wizard", "witch", "mythology", "fantasy world", "whimsical"],
    penalize: ["Horror", "Science Fiction"],
  },
  Inspired: {
    genres: ["History", "Documentary", "Music"],
    keywords: ["based on true story", "biography", "sports", "underdog", "inspirational", "hopeful", "admiring"],
    penalize: ["Horror", "War"],
  },
};

export const EXPERIENCE_PROFILES: Readonly<Record<Experience, ContextProfile>> = {
  Easy: {
    genres: ["Comedy", "Family", "Animation", "Romance"],
    keywords: ["feel-good", "coming of age"],
    penalize: [],
  },
  Engaging: {
    genres: ["Drama", "Mystery", "Science Fiction", "History"],
    keywords: ["twist ending", "plot twist", "based on true story", "philosophy"],
    penalize: [],
  },
  Intense: {
    genres: ["Thriller", "Horror", "War", "Crime"],
    keywords: ["survival", "serial killer", "revenge", "psychological thriller"],
    penalize: [],
  },
};

/** Inclusive runtime bounds in minutes (null = unbounded) and the label used in reasons. */
export const TIME_RANGES: Readonly<
  Record<TimeOption, { min: number | null; max: number | null; label: string }>
> = {
  "<90": { min: null, max: 90, label: "Under 90 min" },
  "90–120": { min: 90, max: 120, label: "90–120 min" },
  "2+ hours": { min: 120, max: null, label: "2+ hours" },
};

/**
 * Recommend's minimum-rating filter: a hard filter on the movie's TMDB
 * audience rating (vote_average, the gold "8.1/10" on every card). A movie
 * with no audience rating never passes once a minimum is chosen.
 */
export const MIN_RATINGS = ["6+", "7+", "8+"] as const;
export type MinRating = (typeof MIN_RATINGS)[number];
export const MIN_RATING_THRESHOLDS: Readonly<Record<MinRating, { min: number; label: string }>> = {
  "6+": { min: 6, label: "Rated 6+" },
  "7+": { min: 7, label: "Rated 7+" },
  "8+": { min: 8, label: "Rated 8+" },
};

/** Genre/keyword hits in one dimension that count as a full match. */
export const CONTEXT_HITS_FOR_FULL_MATCH = 2;
/** Subtracted from contextMatch per penalized genre the movie has. */
export const CONTEXT_PENALTY_PER_GENRE = 0.5;
/** Discovery slider: 0 = Safe Pick, 100 = Surprise Me. */
export const DISCOVERY_MIN = 0;
export const DISCOVERY_MAX = 100;
export const DISCOVERY_DEFAULT = 50;

// ─── Explanations (explain.ts) ──────────────────────────────────────────────

/** Shared keywords/genres named in a "Because you loved …" reason. */
export const EXPLAIN_SHARED_TERMS = 2;
/**
 * An anchor rated at least this many points above its crowd score (movie_avg),
 * whose reputation is below the catalog average, is explained as "You rated
 * {title} higher than most viewers": an under-appreciated film the user loved.
 */
export const CROWD_GAP_REASON_POINTS = 2;
export const REASON_COLD_START = "Popular and highly rated";
