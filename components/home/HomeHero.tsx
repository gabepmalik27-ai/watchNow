"use client";

// Client component: next/image only accepts a loader function prop in client
// code (see PosterBlock), and the slideshow keeps timer state.

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TryDemoButton } from "@/components/ui/TryDemoButton";
import { cx } from "@/lib/cx";
import { useMovieDetail } from "@/lib/movie-detail";
import { tmdbImageLoader } from "@/lib/tmdb-image";
import type { CatalogMovie } from "@/types/movie";

/** How long each movie stays behind the headline before fading to the next. */
const SLIDE_INTERVAL_MS = 5000;

export type HeroSlide = {
  movie: CatalogMovie;
  /** The recommender's one-line reason; null for non-personal picks. */
  reason: string | null;
};

type HomeHeroProps = {
  /** Movies with a backdrop_path. Empty → the hero shows no image. */
  slides: HeroSlide[];
  /** Caption label, e.g. "Top pick for you" or "Top rated". */
  label: string;
};

const PRIMARY_CTA =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-electric px-6 text-sm font-semibold text-text shadow-[0_8px_32px_-8px_rgba(47,123,255,0.8)] transition-colors hover:bg-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight";
const SECONDARY_CTA =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 bg-midnight/50 px-6 text-sm font-semibold text-text backdrop-blur transition-colors hover:border-soft-blue hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight";

/** Fisher–Yates on a copy. */
function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * The landing hero: "Watch Now. Your Way." over a full-bleed movie backdrop
 * that fades to the next pick every few seconds. A small caption in the
 * corner names the movie (and opens its details).
 *
 * Give it a `key` that changes with the slides so a new set starts fresh.
 *
 * Accessibility: rotation pauses on hover and keyboard focus, there's a
 * visible Pause control (WCAG 2.2.2), and it never rotates for
 * reduced-motion users. Controls are words and dots, never ▶ icons, so
 * nothing looks like a play button.
 */
export function HomeHero({ slides: initialSlides, label }: HomeHeroProps) {
  const { openMovie } = useMovieDetail();
  // Server and first client render use the given order (no hydration
  // mismatch); the order is shuffled once mounted.
  const [slides, setSlides] = useState(initialSlides);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setSlides(shuffled(initialSlides));
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // Runs once per mount; HomeTop remounts this with a new key when the slides change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = slides.length;
  const rotating = count > 1 && !paused && !hovering && !focusWithin && !reducedMotion;

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setIndex((i) => (i + 1) % count);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [rotating, count]);

  const active = count > 0 ? slides[index % count] : null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured movies"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setFocusWithin(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false);
      }}
      className="relative isolate flex min-h-[560px] flex-col justify-between overflow-hidden rounded-2xl border border-border bg-panel tablet:min-h-[520px] desktop:min-h-[580px]"
    >
      {/* Every backdrop is stacked; only the active one is opaque, so changes cross-fade. */}
      {slides.map((slide, i) => (
        <div
          key={slide.movie.id}
          aria-hidden="true"
          className={cx(
            "absolute inset-0 -z-20 transition-opacity duration-[1200ms] ease-in-out",
            i === index ? "opacity-100" : "opacity-0",
          )}
        >
          <Image
            loader={tmdbImageLoader}
            src={slide.movie.backdrop_path as string}
            alt=""
            fill
            priority={i === 0}
            sizes="(min-width: 1440px) 1296px, 100vw"
            className={cx(
              "object-cover object-center transition-transform ease-linear",
              // A slow push-in while the movie is up.
              i === index ? "scale-105 duration-[6000ms]" : "scale-100 duration-0",
            )}
          />
        </div>
      ))}

      {/*
        Keep the image bright: darken only where text sits. Desktop/tablet:
        a band on the left behind the headline. Phones: the lower part,
        where the text stacks.
      */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent via-midnight/70 to-midnight tablet:bg-gradient-to-r tablet:from-midnight/95 tablet:via-midnight/55 tablet:to-transparent"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 hidden h-32 bg-gradient-to-t from-midnight/80 to-transparent tablet:block"
      />

      <div className="flex flex-1 flex-col justify-end gap-6 px-6 pb-6 pt-48 tablet:max-w-2xl tablet:justify-center tablet:px-12 tablet:py-12 desktop:px-16">
        <p className="text-xs font-bold uppercase tracking-widest text-soft-blue">Find What Moves You</p>
        <h1 className="text-4xl font-bold leading-tight text-text drop-shadow-[0_2px_16px_rgba(4,13,22,0.8)] tablet:text-6xl">
          Watch Now.
          <br />
          <span className="text-electric">Your Way.</span>
        </h1>
        <p className="max-w-md text-base text-text/80 tablet:text-lg">
          Personalized recommendations for every mood, moment, and movie lover.
        </p>
        <div className="flex flex-wrap gap-4">
          <Link href="/recommend" className={PRIMARY_CTA}>
            Find a Movie for Tonight <span aria-hidden="true">→</span>
          </Link>
          <Link href="/rate" className={SECONDARY_CTA}>
            Rate Movies
          </Link>
          {/* Signed-out only: a pre-filled guest account, so visitors see real recommendations. */}
          <TryDemoButton
            className={cx(SECONDARY_CTA, "border-electric disabled:cursor-wait disabled:opacity-70")}
            errorClassName="max-w-xs rounded-xl bg-midnight/80 px-4 py-2 text-sm text-danger"
          />
        </div>
      </div>

      {active ? (
        <div className="flex flex-col gap-1 px-6 pb-6 tablet:absolute tablet:bottom-6 tablet:right-6 tablet:items-end tablet:rounded-xl tablet:bg-midnight/60 tablet:px-4 tablet:pb-1 tablet:pt-3 tablet:text-right tablet:backdrop-blur-md">
          {/* Announces the movie only when the user changes it, not on every auto-fade. */}
          <div aria-live={rotating ? "off" : "polite"} className="flex max-w-sm flex-col gap-0.5 tablet:items-end">
            <span className="text-xs font-semibold uppercase tracking-widest text-soft-blue">{label}</span>
            <button
              type="button"
              onClick={(event) => openMovie(active.movie, event.currentTarget)}
              className="w-fit rounded text-base font-semibold text-text drop-shadow hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric tablet:text-right"
            >
              {active.movie.title}
              {active.movie.release_year !== null ? (
                <span className="font-normal text-text/70"> ({active.movie.release_year})</span>
              ) : null}
            </button>
            {active.reason ? <span className="text-xs text-text/75">{active.reason}</span> : null}
          </div>

          {count > 1 ? (
            <div className="flex items-center">
              {slides.map((slide, i) => (
                <button
                  key={slide.movie.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show ${slide.movie.title}`}
                  aria-current={i === index ? "true" : undefined}
                  className="flex h-11 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
                >
                  {/* The active dot is wider, not just brighter, so it isn't color alone. */}
                  <span
                    aria-hidden="true"
                    className={cx(
                      "h-1.5 rounded-full transition-all duration-300",
                      i === index ? "w-5 bg-text" : "w-1.5 bg-text/40",
                    )}
                  />
                </button>
              ))}
              {reducedMotion ? null : (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="ml-2 min-h-11 rounded px-2 text-xs font-semibold text-text/70 hover:text-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
                >
                  {paused ? "Resume" : "Pause"}
                  <span className="sr-only"> slideshow</span>
                </button>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
