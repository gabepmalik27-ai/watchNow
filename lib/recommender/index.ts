import { calibrate, l1Distance, mixOf } from "@/lib/recommender/calibrate";
import {
  CALIBRATION_LAMBDA_FOR_YOU,
  CALIBRATION_LAMBDA_RECOMMEND,
  COLD_START_MIN_RATINGS,
  FOR_YOU_PINNED,
  FOR_YOU_ROTATION_DEPTH,
  FOR_YOU_WEIGHTS,
  MAX_PER_DIRECTOR,
  PERSONAL_FEATURES,
  PREFERENCES_ONLY_FOR_YOU_WEIGHTS,
  PREFERENCES_ONLY_RECOMMEND_WEIGHTS,
  RECOMMEND_WEIGHTS,
  type FeatureName,
} from "@/lib/recommender/constants";
import {
  contextMatch,
  hasContextSelection,
  passesRatingFilter,
  passesTimeFilter,
  rarityTargetFromDiscovery,
  type RecommendContext,
} from "@/lib/recommender/context";
import { explain } from "@/lib/recommender/explain";
import { rotateForDay } from "@/lib/recommender/rotate";
import { makePercentile, meanVoteAverage } from "@/lib/recommender/features";
import { isEmptyPreferences, resolvePreferences, type StatedTrait } from "@/lib/recommender/preferences";
import {
  buildProfile,
  genreTarget,
  type GenreMix,
  type StatedDetail,
  type TasteProfile,
} from "@/lib/recommender/profile";
import {
  applyDirectorCapWithStats,
  effectiveWeights,
  scoreCandidates,
  type ScoreBreakdown,
  type ScoredCandidate,
} from "@/lib/recommender/score";
import type { CatalogMovie, RecMovie, RecUserRow, UserPreferences } from "@/types/movie";

export type { RecommendContext } from "@/lib/recommender/context";
export type { ScoreBreakdown } from "@/lib/recommender/score";

export type Recommendation = {
  movieId: number;
  title: string;
  score: number;
  reason: string;
  breakdown: ScoreBreakdown;
};

/**
 * Where candidates went, so a list shorter than requested can be explained
 * (shown in the ?debug=1 panels).
 */
export type RankDiagnostics = {
  requested: number;
  returned: number;
  poolSize: number;
  /** Pool movies the user already rated, watched, watchlisted or dismissed. */
  excludedByUser: number;
  /** Removed by Recommend's hard runtime filter (0 for For You). */
  removedByTimeFilter: number;
  /** Removed by Recommend's minimum-rating filter, after the time filter (0 for For You). */
  removedByRatingFilter: number;
  /** Passed over because their director already had MAX_PER_DIRECTOR results. */
  removedByDirectorCap: number;
  /** Scored but dropped because the catalog row was missing (set by the server). */
  missingFromCatalog: number;
  /** Set when the list is a daily rotation (rotate.ts): drawn from the top `depth` on UTC day `day`. */
  rotation?: { depth: number; day: number };
};

/** Genre → share; a plain object so it survives JSON. */
export type GenreShares = Record<string, number>;

/** What calibration did to the list (?debug=1); null when it was skipped. */
export type CalibrationInfo = {
  lambda: number;
  /** p: the user's watched-genre mix, smoothed. */
  target: GenreShares;
  /** q of the score-order list (same length, same director cap). */
  before: GenreShares;
  /** q of the calibrated list that was returned. */
  after: GenreShares;
  l1Before: number;
  l1After: number;
};

/** What the stated preferences did (?debug=1); null when the user stated none. */
export type PreferencesInfo = {
  /** Each matched preference, its observed count, final affinity and stated part. */
  traits: StatedDetail[];
  /** Entries that matched nothing in the catalog. */
  unmatched: string[];
  /** Fewer than COLD_START_MIN_RATINGS ratings: personalization runs on preferences alone. */
  preferencesOnly: boolean;
  /** Personal features with no stated signal, dropped while preferencesOnly. */
  droppedFeatures: FeatureName[];
};

/** The user's baseline numbers (?debug=1). */
export type ProfileSummary = {
  /** The user's average rating, shrunk toward MU_PRIOR. */
  mu: number;
  ratedCount: number;
  /** How mainstream their liked movies are (0 = niche, 1 = most popular). */
  pUser: number;
};

export type RecommendationSet = {
  results: Recommendation[];
  /** True when personalization is off: < COLD_START_MIN_RATINGS ratings and no stated preferences. */
  coldStart: boolean;
  ratedCount: number;
  diagnostics: RankDiagnostics;
  calibration: CalibrationInfo | null;
  profile: ProfileSummary;
  preferences: PreferencesInfo | null;
};

type RankInput = {
  /** The candidate pool (top movies by vote_count). */
  pool: readonly RecMovie[];
  rows: readonly RecUserRow[];
  /** Features for the user's movies that are not in the pool. */
  userFeatures: readonly RecMovie[];
  now: Date;
  limit: number;
  /** What the user says they like; null/omitted = learn from rows only. */
  preferences?: UserPreferences | null;
};

/** Anything the user has rated, watched, watchlisted or dismissed. */
function excludedIds(rows: readonly RecUserRow[]): Set<number> {
  return new Set(
    rows
      .filter((r) => r.rating !== null || r.watched || r.on_watchlist || r.not_interested)
      .map((r) => r.movie_id),
  );
}

/** Personal features with no stated trait to learn from. */
function featuresWithoutSignal(traits: readonly StatedTrait[]): FeatureName[] {
  const has = (types: readonly string[]) => traits.some((t) => types.includes(t.type));
  const signal: Record<string, boolean> = {
    keyword: has(["keyword"]),
    genre: has(["genre"]),
    people: has(["director", "cast"]),
  };
  return PERSONAL_FEATURES.filter((feature) => !signal[feature]);
}

function prepare(input: RankInput) {
  const featuresById = new Map<number, RecMovie>();
  for (const movie of input.userFeatures) featuresById.set(movie.id, movie);
  for (const movie of input.pool) featuresById.set(movie.id, movie);
  const popularityPercentile = makePercentile(input.pool.map((m) => m.popularity));
  const poolMean = meanVoteAverage(input.pool);
  // Names resolve against every movie we have features for, sorted by id.
  const known = [...featuresById.values()].sort((a, b) => a.id - b.id);
  const resolved = resolvePreferences(input.preferences, known);
  const stated = resolved.traits;
  const profile = buildProfile(input.rows, featuresById, popularityPercentile, input.now, poolMean, stated);
  const poolGenres = [...new Set(input.pool.flatMap((m) => m.genres))].sort();
  const target = genreTarget(input.rows, featuresById, input.now, poolGenres, stated);
  const excluded = excludedIds(input.rows);
  // Sorted by id so the result never depends on the order the pool arrived in.
  const candidates = input.pool
    .filter((movie) => !excluded.has(movie.id))
    .sort((a, b) => a.id - b.id);
  const fewRatings = profile.ratedCount < COLD_START_MIN_RATINGS;
  const preferencesOnly = fewRatings && stated.length > 0;
  const droppedFeatures = preferencesOnly ? featuresWithoutSignal(stated) : [];
  const hasStated = !isEmptyPreferences(input.preferences);
  return {
    featuresById,
    popularityPercentile,
    profile,
    candidates,
    poolMean,
    target,
    // Personalization is off only with few ratings AND nothing stated.
    coldStart: fewRatings && stated.length === 0,
    preferencesOnly,
    // Calibration corrects drift from a watch history, so it needs one:
    // it's skipped below COLD_START_MIN_RATINGS, with or without preferences.
    fewRatings,
    droppedFeatures,
    summary: { mu: profile.mu, ratedCount: profile.ratedCount, pUser: profile.pUser },
    preferencesInfo: hasStated
      ? { traits: [...profile.stated], unmatched: resolved.unmatched, preferencesOnly, droppedFeatures }
      : null,
  };
}

const toShares = (mix: GenreMix): GenreShares => Object.fromEntries(mix);

/**
 * The final list: the calibrated re-rank, or plain score order (with the
 * director cap) during cold start or when the user has no watched genres.
 */
function selectResults(
  scored: readonly ScoredCandidate[],
  target: GenreMix,
  options: { limit: number; lambda: number; maxPerDirector: number; calibrate: boolean },
): { results: ScoredCandidate[]; skippedByDirectorCap: number; calibration: CalibrationInfo | null } {
  const plain = applyDirectorCapWithStats(scored, options.limit, options.maxPerDirector);
  if (!options.calibrate || target.size === 0) {
    return { results: plain.results, skippedByDirectorCap: plain.skipped, calibration: null };
  }
  const calibrated = calibrate(scored, target, options.limit, options.lambda, options.maxPerDirector);
  const before = mixOf(plain.results.map((c) => c.movie));
  const after = mixOf(calibrated.results.map((c) => c.movie));
  return {
    results: calibrated.results,
    skippedByDirectorCap: calibrated.skippedByDirectorCap,
    calibration: {
      lambda: options.lambda,
      target: toShares(target),
      before: toShares(before),
      after: toShares(after),
      l1Before: l1Distance(target, before),
      l1After: l1Distance(target, after),
    },
  };
}

function toRecommendation(
  scored: ReturnType<typeof scoreCandidates>[number],
  profile: TasteProfile,
  featuresById: ReadonlyMap<number, RecMovie>,
  context: RecommendContext | null,
): Recommendation {
  return {
    movieId: scored.movie.id,
    title: scored.movie.title,
    score: scored.breakdown.score,
    reason: explain(scored, profile, featuresById, context),
    breakdown: scored.breakdown,
  };
}

function scoreForYou(input: RankInput) {
  const prep = prepare(input);
  const scored = scoreCandidates({
    candidates: prep.candidates,
    profile: prep.profile,
    popularityPercentile: prep.popularityPercentile,
    poolMean: prep.poolMean,
    weights: effectiveWeights(prep.preferencesOnly ? PREFERENCES_ONLY_FOR_YOU_WEIGHTS : FOR_YOU_WEIGHTS, {
      coldStart: prep.coldStart,
      hasContext: false,
      unavailable: prep.droppedFeatures,
    }),
    coldStart: prep.coldStart,
    rarityTarget: prep.profile.pUser,
  });
  return { prep, scored };
}

function selectForYou(
  input: RankInput,
  { prep, scored }: ReturnType<typeof scoreForYou>,
): RecommendationSet {
  const top = selectResults(scored, prep.target, {
    limit: input.limit,
    lambda: CALIBRATION_LAMBDA_FOR_YOU,
    maxPerDirector: MAX_PER_DIRECTOR,
    calibrate: !prep.fewRatings,
  });
  return {
    results: top.results.map((s) => toRecommendation(s, prep.profile, prep.featuresById, null)),
    coldStart: prep.coldStart,
    ratedCount: prep.profile.ratedCount,
    diagnostics: {
      requested: input.limit,
      returned: top.results.length,
      poolSize: input.pool.length,
      excludedByUser: input.pool.length - prep.candidates.length,
      removedByTimeFilter: 0,
      removedByRatingFilter: 0,
      removedByDirectorCap: top.skippedByDirectorCap,
      missingFromCatalog: 0,
    },
    calibration: top.calibration,
    profile: prep.summary,
    preferences: prep.preferencesInfo,
  };
}

/** For You / Home: taste profile only, rarity target = pUser, ≤ 2 per director. */
export function rankForYou(input: RankInput): RecommendationSet {
  return selectForYou(input, scoreForYou(input));
}

export type ForYouPageInput = Omit<RankInput, "limit"> & {
  /** UTC day number (lib/day.ts): which daily slice page 0 shows. */
  day: number;
  /** 0 = the daily first page; 1, 2, … = the endless continuation. */
  page: number;
  pageSize: number;
};

/**
 * One page of the endless For You list. Page 0 is today's slice of the top
 * FOR_YOU_ROTATION_DEPTH (rotateForDay: calibrated, the #1 pick pinned).
 * Later pages are every other candidate in plain score order, so the movies
 * page 0 skipped today come first, and the list runs until the pool does.
 * Scored once per call; the same inputs and day always give the same pages.
 */
export function rankForYouPage(input: ForYouPageInput): RecommendationSet & { hasMore: boolean } {
  const { day, page, pageSize } = input;
  const ranked = scoreForYou({ ...input, limit: pageSize });
  const deep = selectForYou({ ...input, limit: Math.max(pageSize, FOR_YOU_ROTATION_DEPTH) }, ranked);
  const first = rotateForDay(deep, day, { pinned: FOR_YOU_PINNED, show: pageSize });
  const shownFirst = new Set(first.results.map((r) => r.movieId));
  const rest = ranked.scored.filter((s) => !shownFirst.has(s.movie.id));
  if (page === 0) return { ...first, hasMore: rest.length > 0 };

  const slice = rest.slice((page - 1) * pageSize, page * pageSize);
  const { prep } = ranked;
  return {
    ...first,
    results: slice.map((s) => toRecommendation(s, prep.profile, prep.featuresById, null)),
    diagnostics: { ...first.diagnostics, requested: pageSize, returned: slice.length, rotation: undefined },
    hasMore: rest.length > page * pageSize,
  };
}

/** Recommend: hard time and minimum-rating filters, context feature, rarity target from Discovery. */
export function rankForContext(
  input: RankInput & { context: RecommendContext },
): RecommendationSet {
  const prep = prepare(input);
  const { context } = input;
  const hasContext = hasContextSelection(context);
  const timed = prep.candidates.filter((m) => passesTimeFilter(m.runtime_min, context.time));
  const rated = timed.filter((m) => passesRatingFilter(m.vote_average, m.vote_count, context.minRating));
  const scored = scoreCandidates({
    candidates: rated,
    profile: prep.profile,
    popularityPercentile: prep.popularityPercentile,
    poolMean: prep.poolMean,
    weights: effectiveWeights(prep.preferencesOnly ? PREFERENCES_ONLY_RECOMMEND_WEIGHTS : RECOMMEND_WEIGHTS, {
      coldStart: prep.coldStart, hasContext , unavailable: prep.droppedFeatures }),
    coldStart: prep.coldStart,
    rarityTarget: rarityTargetFromDiscovery(context.discovery),
    contextMatch: hasContext ? (movie) => contextMatch(movie, context) : undefined,
  });
  // Recommend has no director cap.
  const top = selectResults(scored, prep.target, {
    limit: input.limit,
    lambda: CALIBRATION_LAMBDA_RECOMMEND,
    maxPerDirector: Infinity,
    calibrate: !prep.fewRatings,
  });
  return {
    results: top.results.map((s) => toRecommendation(s, prep.profile, prep.featuresById, context)),
    coldStart: prep.coldStart,
    ratedCount: prep.profile.ratedCount,
    diagnostics: {
      requested: input.limit,
      returned: top.results.length,
      poolSize: input.pool.length,
      excludedByUser: input.pool.length - prep.candidates.length,
      removedByTimeFilter: prep.candidates.length - timed.length,
      removedByRatingFilter: timed.length - rated.length,
      removedByDirectorCap: 0,
      missingFromCatalog: 0,
    },
    calibration: top.calibration,
    profile: prep.summary,
    preferences: prep.preferencesInfo,
  };
}

/** A recommendation with its catalog row, as the API and pages receive it. */
export type RecommendedMovie = Recommendation & { movie: CatalogMovie };

export type RecommendationResponse = Omit<RecommendationSet, "results"> & {
  results: RecommendedMovie[];
};

/** One page of the endless For You list (GET /api/recommend?page=N). */
export type ForYouResponse = RecommendationResponse & { hasMore: boolean };
