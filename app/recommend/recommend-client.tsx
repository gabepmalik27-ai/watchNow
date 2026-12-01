"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { FeaturedPick } from "@/components/movie/FeaturedPick";
import { MovieDetailButton } from "@/components/movie/MovieDetailButton";
import { PosterBlock } from "@/components/movie/PosterBlock";
import { PageContainer } from "@/components/layout/PageContainer";
import { DiagnosticsPanel } from "@/components/ui/DiagnosticsPanel";
import { EmptyState } from "@/components/ui/EmptyState";
import { OptionIcon, type OptionIconName } from "@/components/ui/OptionIcon";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/lib/cx";
import { formatAudienceRating } from "@/lib/rating-scale";
import type { ArtMovie, RecommendArt } from "@/lib/recommend-art";
import { tmdbImageLoader } from "@/lib/tmdb-image";
import { timeLabel } from "@/lib/recommender/context";
import type {
  CalibrationInfo,
  PreferencesInfo,
  ProfileSummary,
  RankDiagnostics,
  RecommendContext,
  RecommendationResponse,
  RecommendedMovie,
  ScoreBreakdown,
} from "@/lib/recommender";
import {
  DISCOVERY_DEFAULT,
  DISCOVERY_MAX,
  DISCOVERY_MIN,
  EXPERIENCES,
  MIN_RATINGS,
  FEATURES,
  MOODS,
  RECOMMEND_MAX_RESULTS,
  RECOMMEND_RESULT_COUNT,
  TIMES,
  type Experience,
  type MinRating,
  type Mood,
  type TimeOption,
} from "@/lib/recommender/constants";

type ChoiceMeta = { icon: OptionIconName; title: string; hint: string };

const MOOD_META: Record<Mood, ChoiceMeta> = {
  Funny: { icon: "funny", title: "Funny", hint: "Laughs guaranteed" },
  Exciting: { icon: "exciting", title: "Exciting", hint: "Edge of your seat" },
  Relaxing: { icon: "relaxing", title: "Relaxing", hint: "Cozy and low-stakes" },
  Romantic: { icon: "romantic", title: "Romantic", hint: "Love is in the air" },
  Scary: { icon: "scary", title: "Scary", hint: "Lights off, if you dare" },
  Emotional: { icon: "emotional", title: "Emotional", hint: "Bring tissues" },
  Magical: { icon: "magical", title: "Magical", hint: "Escape to another world" },
  Inspired: { icon: "inspired", title: "Inspired", hint: "True stories and underdogs" },
};
const TIME_META: Record<TimeOption, ChoiceMeta> = {
  "<90": { icon: "time-short", title: "Under 90 min", hint: "A quick one" },
  "90–120": { icon: "time-standard", title: "90–120 min", hint: "Standard length" },
  "2+ hours": { icon: "time-long", title: "2+ hours", hint: "Settle in" },
};
const MIN_RATING_META: Record<MinRating, ChoiceMeta> = {
  "6+": { icon: "rating-6", title: "6+ rated", hint: "Skip the duds" },
  "7+": { icon: "rating-7", title: "7+ rated", hint: "Well liked" },
  "8+": { icon: "rating-8", title: "8+ rated", hint: "Crowd favorites only" },
};
const EXPERIENCE_META: Record<Experience, ChoiceMeta> = {
  Easy: { icon: "easy", title: "Easy", hint: "Switch your brain off" },
  Engaging: { icon: "engaging", title: "Engaging", hint: "Something to think about" },
  Intense: { icon: "intense", title: "Intense", hint: "Hold on tight" },
};

const TILE_BASE =
  "group relative isolate flex flex-col overflow-hidden rounded-2xl border text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight motion-safe:hover:-translate-y-0.5";

/** How long a tile shows each still: TILE_STILL_BASE_MS plus up to TILE_STILL_SPREAD_MS, varied per tile. */
const TILE_STILL_BASE_MS = 6000;
const TILE_STILL_SPREAD_MS = 3000;
/** Cross-fade length; keep in sync with duration-1000 below. */
const TILE_STILL_FADE_MS = 1000;
/** Tiles on the page, for spreading their timings (17: 8 moods + 3 + 3 + 3). */
const TILE_COUNT = MOODS.length + TIMES.length + EXPERIENCES.length + MIN_RATINGS.length;
/** Where each step's first tile sits in that count. */
const FIRST_TILE = {
  mood: 0,
  time: MOODS.length,
  experience: MOODS.length + TIMES.length,
  rating: MOODS.length + TIMES.length + EXPERIENCES.length,
} as const;

/**
 * Each tile's own rhythm, from its place on the page, so neighbours never
 * change together: a period between BASE and BASE + SPREAD, and a first
 * change 2–8 s after load. 5 and 7 share no factor with 17, so every tile
 * gets a different step.
 */
function tileTiming(position: number): { period: number; firstDelay: number } {
  const step = (n: number) => ((position * n) % TILE_COUNT) / TILE_COUNT;
  return {
    period: TILE_STILL_BASE_MS + Math.round(step(5) * TILE_STILL_SPREAD_MS),
    firstDelay: 2000 + Math.round(step(7) * TILE_STILL_BASE_MS),
  };
}

type ChoiceTileProps = {
  meta: ChoiceMeta;
  /** Catalog movies that fit the option, best first; without any the tile is icon-only. */
  stills: readonly ArtMovie[];
  /** The tile's place on the page (0 to TILE_COUNT − 1), which sets its rotation rhythm. */
  position: number;
  /** Page-level stop: the Pause control or reduced motion. */
  rotationPaused: boolean;
  selected: boolean;
  onClick: () => void;
};

function ChoiceTile({ meta, stills, position, rotationPaused, selected, onClick }: ChoiceTileProps) {
  const count = stills.length;
  /** The still on top, and the one it is fading in over (cleared once the fade ends). */
  const [shown, setShown] = useState<{ index: number; prev: number | null }>({ index: 0, prev: null });
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  // A chosen option keeps its still, and one being looked at holds still too.
  const rotating = count > 1 && !rotationPaused && !hovering && !focused && !selected;
  const { period, firstDelay } = tileTiming(position);

  useEffect(() => {
    if (!rotating) return;
    let timer = window.setTimeout(function tick() {
      if (document.visibilityState === "visible") {
        setShown((s) => ({ index: (s.index + 1) % count, prev: s.index }));
      }
      timer = window.setTimeout(tick, period);
    }, firstDelay);
    return () => window.clearTimeout(timer);
  }, [rotating, count, period, firstDelay]);

  useEffect(() => {
    if (shown.prev === null) return;
    const timer = window.setTimeout(() => setShown((s) => ({ ...s, prev: null })), TILE_STILL_FADE_MS + 100);
    return () => window.clearTimeout(timer);
  }, [shown]);

  const art = count > 0 ? stills[shown.index % count] : undefined;
  // Mount only what's needed: the still on top, the one under it while it fades
  // in, and the next one (so it's loaded before its turn).
  const next = count > 1 ? (shown.index + 1) % count : null;
  const mounted = [...new Set([shown.prev, shown.index, next].filter((i): i is number => i !== null))];

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className={cx(
        TILE_BASE,
        art
          ? "min-h-32 justify-end p-2 tablet:min-h-40 tablet:p-4 desktop:min-h-48"
          : "min-h-24 items-center justify-center gap-1 px-2 py-4 text-center tablet:min-h-32 tablet:items-start tablet:px-6 tablet:text-left",
        selected
          ? "border-electric bg-electric/15 shadow-[0_0_0_1px_var(--electric),0_12px_32px_-12px_rgba(47,123,255,0.7)]"
          : art
            ? "border-border bg-panel hover:border-soft-blue/60"
            : "border-border bg-panel hover:border-soft-blue/60 hover:bg-raised",
      )}
    >
      {art ? (
        <>
          <span aria-hidden="true" className="absolute inset-0 -z-20">
            {mounted.map((i) => {
              const still = stills[i];
              const role = i === shown.index ? "current" : i === shown.prev ? "prev" : "next";
              return (
                <span
                  key={still.id}
                  className={cx(
                    "absolute inset-0",
                    // The new still fades in on top; the old one stays opaque underneath until it's covered.
                    role === "current" && "z-10 opacity-100 transition-opacity duration-1000 ease-in-out",
                    role === "prev" && "opacity-100",
                    role === "next" && "opacity-0",
                  )}
                >
                  <Image
                    loader={tmdbImageLoader}
                    src={still.backdrop_path}
                    // Decorative: the tile's text names the option.
                    alt=""
                    fill
                    sizes="(min-width: 1200px) 360px, (min-width: 768px) 33vw, 34vw"
                    className={cx(
                      "object-cover transition duration-500 motion-safe:group-hover:scale-105",
                      selected ? "saturate-100" : "saturate-[.65] group-hover:saturate-100",
                    )}
                  />
                </span>
              );
            })}
          </span>
          {/* Darkest at the bottom, where the text sits, for AA contrast at any backdrop. */}
          <span
            aria-hidden="true"
            className={cx(
              "absolute inset-0 -z-10 bg-gradient-to-t from-midnight via-midnight/75 to-midnight/10",
              selected && "bg-gradient-to-t from-midnight via-midnight/60 to-electric/30",
            )}
          />
        </>
      ) : null}
      {/* Selection is shown by the check and border, not color alone. */}
      {selected ? (
        <span
          aria-hidden="true"
          className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-electric text-xs font-bold text-text tablet:right-4 tablet:top-4"
        >
          ✓
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className={cx(
          "flex items-center justify-center transition-colors",
          art ? "mb-2 h-8 w-8 rounded-lg backdrop-blur-sm tablet:h-10 tablet:w-10 tablet:rounded-xl" : "mb-1 h-10 w-10 rounded-xl tablet:mb-2 tablet:h-11 tablet:w-11",
          selected ? "bg-electric text-text" : art ? "bg-midnight/60 text-soft-blue ring-1 ring-white/10" : "bg-electric/15 text-soft-blue",
        )}
      >
        <OptionIcon name={meta.icon} size={art ? 18 : 22} />
      </span>
      <span className="text-sm font-semibold text-text tablet:text-base">{meta.title}</span>
      <span className={cx("hidden text-xs tablet:block", art ? "text-text/80" : "text-muted")}>{meta.hint}</span>
      {art ? (
        <span className="mt-1 hidden truncate text-[11px] text-muted desktop:block">Still: {art.title}</span>
      ) : null}
    </button>
  );
}

type StepProps<T extends string> = {
  step: number;
  question: string;
  /** Shown after the question, e.g. "(optional)". */
  note: string;
  options: readonly T[];
  meta: Record<T, ChoiceMeta>;
  art: Partial<Record<T, ArtMovie[]>> | undefined;
  /** The first tile's place on the page (FIRST_TILE). */
  firstTile: number;
  rotationPaused: boolean;
  selected: readonly T[];
  /** Tapping a tile: select it, or clear it when it's already selected. */
  onToggle: (option: T) => void;
};

/** One numbered question with big tiles; tapping a chosen tile again clears it. */
function Step<T extends string>({
  step,
  question,
  note,
  options,
  meta,
  art,
  firstTile,
  rotationPaused,
  selected,
  onToggle,
}: StepProps<T>) {
  const id = `step-${step}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="flex items-center gap-3 text-base font-semibold text-text tablet:text-lg">
        <StepNumber n={step} done={selected.length > 0} />
        {question}
        <span className="text-xs font-normal text-muted">{note}</span>
      </h2>
      <div
        className={cx(
          "grid gap-2 tablet:gap-4",
          options.length > 4 ? "grid-cols-2 tablet:grid-cols-4" : "grid-cols-3",
        )}
      >
        {options.map((option, i) => (
          <ChoiceTile
            key={option}
            meta={meta[option]}
            stills={art?.[option] ?? []}
            position={firstTile + i}
            rotationPaused={rotationPaused}
            selected={selected.includes(option)}
            onClick={() => onToggle(option)}
          />
        ))}
      </div>
    </section>
  );
}

/** onToggle for a pick-several step: flips the tapped option, keeping the list in `order`. */
function toggleMany<T>(order: readonly T[], set: (update: (current: T[]) => T[]) => void) {
  return (option: T) =>
    set((current) => order.filter((o) => (o === option ? !current.includes(o) : current.includes(o))));
}

/** onToggle for a pick-one step: the tapped option, or nothing if it was already chosen. */
function toggleOne<T>(set: (update: (current: T | null) => T | null) => void) {
  return (option: T) => set((current) => (current === option ? null : option));
}

function StepNumber({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
        done ? "border-electric bg-electric text-text" : "border-border bg-panel text-muted",
      )}
    >
      {done ? "✓" : n}
    </span>
  );
}

function discoveryLabel(value: number): string {
  return value <= 33 ? "Safe Pick" : value >= 67 ? "Surprise Me" : "Balanced";
}

const fmt = (n: number) => n.toFixed(3);

/** Hidden behind ?debug=1: the full score breakdown for one result. */
function BreakdownPanel({ breakdown }: { breakdown: ScoreBreakdown }) {
  return (
    <details className="rounded-xl border border-border bg-panel p-2 text-xs text-muted">
      <summary className="cursor-pointer font-semibold text-text">
        Score {fmt(breakdown.score)}
      </summary>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr>
            <th className="font-semibold">Feature</th>
            <th className="font-semibold">Value</th>
            <th className="font-semibold">Weight</th>
            <th className="font-semibold">Contrib.</th>
          </tr>
        </thead>
        <tbody>
          {FEATURES.map((feature) => (
            <tr key={feature}>
              <td>{feature}</td>
              <td>{fmt(breakdown.features[feature])}</td>
              <td>{fmt(breakdown.weights[feature])}</td>
              <td>{fmt(breakdown.contributions[feature])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2">
        raw taste matches (affinities on the 1–10 rating scale): kw {fmt(breakdown.raw.keyword)} · genre {fmt(breakdown.raw.genre)} · people{" "}
        {fmt(breakdown.raw.people)}
      </p>
      <p>
        popularity pct {fmt(breakdown.popularityPercentile)} · target {fmt(breakdown.rarityTarget)}
        {breakdown.coldStart ? " · cold start" : ""}
      </p>
      {breakdown.stated.length > 0 ? (
        <p>
          matches your stated preferences:{" "}
          {[
            ...new Set(
              breakdown.stated.map(
                (t) => `${t.source === "movie type" ? t.label : t.value} (${t.weight > 0 ? "+" : ""}${t.weight})`,
              ),
            ),
          ].join(" · ")}
        </p>
      ) : null}
    </details>
  );
}

type Status =
  | { kind: "incomplete" }
  | { kind: "loading" }
  | {
      kind: "results";
      /** Every result fetched so far, best first. Shown one page (RECOMMEND_RESULT_COUNT) at a time. */
      results: RecommendedMovie[];
      /** Which page of `results` is on screen; "Show different picks" moves it on. */
      page: number;
      diagnostics: RankDiagnostics;
      calibration: CalibrationInfo | null;
      profile: ProfileSummary;
      preferences: PreferencesInfo | null;
      /** The filters these results are for, so more picks extend the same list. */
      context: RecommendContext;
      /** False once the list hit RECOMMEND_MAX_RESULTS or came back short. */
      canFetchMore: boolean;
      loadingMore: boolean;
      moreError: boolean;
    }
  | { kind: "error" };

type RecommendClientProps = {
  /** Shows the score breakdown under each result (?debug=1). */
  debug: boolean;
  /** Backdrops for the choice tiles (lib/recommend-art.ts); null falls back to icons. */
  art: RecommendArt | null;
};

async function fetchRecommendations(
  context: RecommendContext,
  count: number,
): Promise<RecommendationResponse> {
  const res = await fetch("/api/recommend", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...context, count }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as RecommendationResponse;
}

const PAGE = RECOMMEND_RESULT_COUNT;

export function RecommendClient({ debug, art }: RecommendClientProps) {
  /** Moods to blend (kept in MOODS order). */
  const [mood, setMood] = useState<Mood[]>([]);
  /** Runtime bands, any of which fits (kept in TIMES order). */
  const [time, setTime] = useState<TimeOption[]>([]);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [minRating, setMinRating] = useState<MinRating | null>(null);
  const [discovery, setDiscovery] = useState(DISCOVERY_DEFAULT);
  const [status, setStatus] = useState<Status>({ kind: "incomplete" });
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  /** Bumped whenever a new set of picks appears, to scroll and move focus to it. */
  const [revealKey, setRevealKey] = useState(0);
  // Tile stills rotate unless the visitor paused them or prefers reduced motion.
  const [stillsPaused, setStillsPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  const rotationPaused = stillsPaused || reducedMotion;
  const anyRotation =
    art !== null &&
    [art.mood, art.experience, art.time, art.rating].some((group) =>
      Object.values(group).some((stills) => (stills?.length ?? 0) > 1),
    );

  useEffect(() => {
    if (revealKey === 0) return;
    const heading = resultsHeadingRef.current;
    if (!heading) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heading.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    // Screen readers land on the new results instead of staying on the button.
    heading.focus({ preventScroll: true });
  }, [revealKey]);

  async function handleGetRecommendations() {
    const context: RecommendContext = { mood, experience, time, discovery, minRating };
    setStatus({ kind: "loading" });
    try {
      const data = await fetchRecommendations(context, PAGE);
      setStatus({
        kind: "results",
        results: data.results,
        page: 0,
        diagnostics: data.diagnostics,
        calibration: data.calibration,
        profile: data.profile,
        preferences: data.preferences,
        context,
        canFetchMore: data.results.length === PAGE && PAGE < RECOMMEND_MAX_RESULTS,
        loadingMore: false,
        moreError: false,
      });
      setRevealKey((k) => k + 1);
    } catch {
      setStatus({ kind: "error" });
    }
  }

  /**
   * Shows the next page of picks for the same filters, fetching it first if
   * needed (the scorer is deterministic, so a bigger count extends the same
   * list). After the last page it wraps back to the first.
   */
  async function handleDifferentPicks() {
    if (status.kind !== "results") return;
    const { context, results, page } = status;
    const next = page + 1;
    if (next * PAGE < results.length) {
      setStatus({ ...status, page: next, moreError: false });
      setRevealKey((k) => k + 1);
      return;
    }
    if (!status.canFetchMore) {
      setStatus({ ...status, page: 0, moreError: false });
      setRevealKey((k) => k + 1);
      return;
    }
    const count = Math.min(results.length + PAGE, RECOMMEND_MAX_RESULTS);
    setStatus({ ...status, loadingMore: true, moreError: false });
    try {
      const data = await fetchRecommendations(context, count);
      // Same inputs give the same order, so only the tail is new; filtering
      // by id also guards against a rating made in between reshuffling it.
      const shown = new Set(results.map((r) => r.movie.id));
      const added = data.results.filter((r) => !shown.has(r.movie.id));
      const all = [...results, ...added];
      setStatus({
        ...status,
        results: all,
        page: added.length > 0 ? next : 0,
        diagnostics: data.diagnostics,
        calibration: data.calibration,
        profile: data.profile,
        preferences: data.preferences,
        canFetchMore: data.results.length === count && count < RECOMMEND_MAX_RESULTS,
        loadingMore: false,
        moreError: false,
      });
      setRevealKey((k) => k + 1);
    } catch {
      setStatus({ ...status, loadingMore: false, moreError: true });
    }
  }

  const chosen = [
    mood.length > 0 ? mood.map((m) => MOOD_META[m].title).join(" + ") : null,
    timeLabel(time),
    experience ? EXPERIENCE_META[experience].title : null,
    minRating ? MIN_RATING_META[minRating].title : null,
  ].filter((x): x is string => x !== null);
  const discoveryText = discoveryLabel(discovery);

  const pageResults =
    status.kind === "results" ? status.results.slice(status.page * PAGE, status.page * PAGE + PAGE) : [];
  const [featured, ...alternatives] = pageResults;
  const isLastPage =
    status.kind === "results" && !status.canFetchMore && (status.page + 1) * PAGE >= status.results.length;

  return (
    <main className="pb-16 pt-8">
      <PageContainer className="flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-soft-blue">Movie night</p>
          <h1 className="text-3xl font-bold text-text tablet:text-4xl">Find a Movie for Tonight</h1>
          <p className="text-muted tablet:text-lg">
            Answer as many as you like. We&rsquo;ll match tonight&rsquo;s mood to your taste.
          </p>
          {anyRotation && !reducedMotion ? (
            // WCAG 2.2.2: the changing backdrops can be stopped. Words, never a ▶ icon.
            <button
              type="button"
              onClick={() => setStillsPaused((p) => !p)}
              className="inline-flex min-h-11 w-fit items-center rounded-full border border-border bg-panel px-4 text-xs font-semibold text-muted transition-colors hover:border-soft-blue hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
            >
              {stillsPaused ? "Resume backdrops" : "Pause backdrops"}
            </button>
          ) : null}
        </div>

        <div className="flex flex-col gap-8">
          <Step
            step={1}
            question="How are you feeling?"
            note="(optional · mix as many as you like)"
            options={MOODS}
            meta={MOOD_META}
            art={art?.mood}
            firstTile={FIRST_TILE.mood}
            rotationPaused={rotationPaused}
            selected={mood}
            onToggle={toggleMany(MOODS, setMood)}
          />
          <Step
            step={2}
            question="How much time do you have?"
            note="(optional · pick any that work)"
            options={TIMES}
            meta={TIME_META}
            art={art?.time}
            firstTile={FIRST_TILE.time}
            rotationPaused={rotationPaused}
            selected={time}
            onToggle={toggleMany(TIMES, setTime)}
          />
          <Step
            step={3}
            question="What kind of watch?"
            note="(optional)"
            options={EXPERIENCES}
            meta={EXPERIENCE_META}
            art={art?.experience}
            firstTile={FIRST_TILE.experience}
            rotationPaused={rotationPaused}
            selected={experience ? [experience] : []}
            onToggle={toggleOne(setExperience)}
          />

          <Step
            step={4}
            question="How well-reviewed?"
            note="(optional)"
            options={MIN_RATINGS}
            meta={MIN_RATING_META}
            art={art?.rating}
            firstTile={FIRST_TILE.rating}
            rotationPaused={rotationPaused}
            selected={minRating ? [minRating] : []}
            onToggle={toggleOne(setMinRating)}
          />

          <section aria-labelledby="step-5" className="flex flex-col gap-3">
            <h2 id="step-5" className="flex items-center gap-3 text-base font-semibold text-text tablet:text-lg">
              <StepNumber n={5} done={discovery !== DISCOVERY_DEFAULT} />
              Safe pick or surprise me?
            </h2>
            <div className="flex max-w-2xl flex-col gap-2 rounded-2xl border border-border bg-panel p-4 tablet:p-6">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted">How far off the beaten path?</span>
                <span className="text-sm font-semibold text-soft-blue" aria-hidden="true">
                  {discoveryText}
                </span>
              </div>
              <input
                type="range"
                min={DISCOVERY_MIN}
                max={DISCOVERY_MAX}
                value={discovery}
                onChange={(event) => setDiscovery(Number(event.target.value))}
                aria-label="Discovery: Safe Pick to Surprise Me"
                aria-valuetext={discoveryText}
                className="h-11 w-full cursor-pointer accent-electric"
              />
              <div className="flex justify-between text-xs text-muted">
                <span>Popular favorites</span>
                <span>Hidden gems</span>
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-col items-start gap-3 rounded-2xl border border-electric/40 bg-gradient-to-r from-electric/15 to-panel p-4 tablet:flex-row tablet:items-center tablet:justify-between tablet:p-6">
          <p className="text-sm text-text tablet:text-base">
            {chosen.length > 0 ? (
              <>
                <span className="text-muted">Tonight: </span>
                <span className="font-semibold">{[...chosen, discoveryText].join(" · ")}</span>
              </>
            ) : (
              <span className="text-muted">No filters? No problem. We&rsquo;ll go on your taste alone.</span>
            )}
          </p>
          <button
            type="button"
            onClick={handleGetRecommendations}
            disabled={status.kind === "loading"}
            className="min-h-12 w-full shrink-0 rounded-full bg-electric px-8 text-base font-semibold text-text shadow-[0_8px_32px_-8px_rgba(47,123,255,0.9)] transition-colors hover:bg-soft-blue disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight tablet:w-fit"
          >
            {status.kind === "loading" ? "Finding your movie…" : "Get My Recommendations →"}
          </button>
        </div>

        {status.kind === "incomplete" ? null : status.kind === "loading" ? (
          <div className="flex flex-col gap-6" role="status" aria-label="Finding recommendations">
            <Skeleton className="h-80 w-full rounded-2xl" />
            <div className="grid grid-cols-2 gap-6 tablet:grid-cols-3 desktop:grid-cols-5">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <Skeleton className="aspect-[2/3] w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))}
            </div>
          </div>
        ) : status.kind === "error" ? (
          <EmptyState
            title="Recommendations are unavailable right now"
            description="We couldn't reach the recommender. Try again in a moment."
            actionLabel="Try again"
            onAction={handleGetRecommendations}
          />
        ) : !featured ? (
          <EmptyState
            title="Nothing matches those filters"
            description="No unwatched movies fit that time and rating. Try a lower minimum rating, a different time, or clear a filter."
          />
        ) : (
          <section className="flex flex-col gap-6" aria-labelledby="results-heading">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2
                id="results-heading"
                ref={resultsHeadingRef}
                tabIndex={-1}
                className="flex scroll-mt-24 items-center gap-2 text-xl font-bold text-text focus:outline-none tablet:text-2xl"
              >
                <span aria-hidden="true" className="h-6 w-1 rounded-full bg-electric" />
                Your Recommendations
              </h2>
              <button
                type="button"
                onClick={handleDifferentPicks}
                disabled={status.loadingMore}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-panel px-5 text-sm font-semibold text-text transition-colors hover:border-soft-blue hover:bg-raised disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
              >
                <span aria-hidden="true">↻</span>
                {status.loadingMore ? "Finding more…" : isLastPage ? "Back to first picks" : "Show different picks"}
              </button>
            </div>
            {status.moreError ? (
              <p role="alert" className="text-sm text-muted">
                Couldn&rsquo;t load more picks. Try again.
              </p>
            ) : null}
            {debug ? (
              <DiagnosticsPanel
                diagnostics={status.diagnostics}
                calibration={status.calibration}
                profile={status.profile}
                preferences={status.preferences}
              />
            ) : null}

            <FeaturedPick movie={featured.movie} reason={featured.reason} eyebrow="Tonight's pick" headingLevel="h3">
              {debug ? <BreakdownPanel breakdown={featured.breakdown} /> : null}
            </FeaturedPick>

            {alternatives.length > 0 ? (
              <div className="flex flex-col gap-4">
                <h3 className="text-lg font-bold text-text">Or try one of these</h3>
                <div className="grid grid-cols-2 gap-6 tablet:grid-cols-3 desktop:grid-cols-5">
                  {alternatives.map(({ movie, reason, breakdown }) => (
                    <div key={movie.id} className="flex flex-col gap-2">
                      <MovieDetailButton movie={movie} className="flex flex-col gap-2">
                        <div className="rounded-xl transition duration-200 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_8px_24px_-8px_rgba(47,123,255,0.55)]">
                          <PosterBlock movie={movie} className="ring-1 ring-inset ring-white/5" />
                        </div>
                        <span className="flex flex-col gap-1 px-1">
                          <span className="text-sm font-semibold text-text">{movie.title}</span>
                          <span className="text-xs text-muted">
                            {movie.release_year !== null ? `${movie.release_year} · ` : null}
                            {movie.runtime_min !== null ? `${movie.runtime_min} min · ` : null}
                            <span className="text-rating">{formatAudienceRating(movie.vote_average, movie.vote_count)}</span>
                          </span>
                        </span>
                      </MovieDetailButton>
                      <p className="px-1 text-xs font-medium text-soft-blue">{reason}</p>
                      {movie.overview ? <p className="line-clamp-3 px-1 text-xs text-muted">{movie.overview}</p> : null}
                      {debug ? <BreakdownPanel breakdown={breakdown} /> : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        )}
      </PageContainer>
    </main>
  );
}
