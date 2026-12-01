"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MovieCard } from "@/components/movie/MovieCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { cx } from "@/lib/cx";
import type { EndlessControls } from "@/lib/use-endless";
import type { CatalogMovie } from "@/types/movie";

type MovieRowProps = {
  title: string;
  movies: CatalogMovie[];
  /** Override how each movie renders. Defaults to MovieCard. */
  renderItem?: (movie: CatalogMovie) => ReactNode;
  /** Endless row (lib/use-endless.ts): loads the next page as the end comes into view. */
  endless?: EndlessControls;
};

/** Arrow keys move one card-ish step; the arrow buttons move most of a screen. */
const KEY_SCROLL_STEP = 320;
const PAGE_SCROLL_FRACTION = 0.8;
/** An endless row asks for more while this many screens' width is still unscrolled. */
const LOAD_AHEAD_SCREENS = 1.5;
const LOADING_CARDS = 3;
const CARD_CLASS = "w-36 shrink-0 snap-start sm:w-40 desktop:w-44";

export function MovieRow({ title, movies, renderItem, endless }: MovieRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const endlessRef = useRef(endless);
  useEffect(() => {
    endlessRef.current = endless;
  });

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    const more = endlessRef.current;
    const unscrolled = el.scrollWidth - el.scrollLeft - el.clientWidth;
    if (more?.hasMore && !more.loading && !more.error && unscrolled < el.clientWidth * LOAD_AHEAD_SCREENS) {
      more.loadMore();
    }
  }, []);

  // Re-check after each page lands too: a page that added nothing visible
  // (all filtered out) must not leave the row stuck at its end.
  const loading = endless?.loading ?? false;
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateScrollState, movies.length, loading]);

  function scrollByAmount(left: number) {
    scrollerRef.current?.scrollBy({ left, behavior: "smooth" });
  }

  function scrollPage(direction: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    scrollByAmount(direction * el.clientWidth * PAGE_SCROLL_FRACTION);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      scrollByAmount(KEY_SCROLL_STEP);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      scrollByAmount(-KEY_SCROLL_STEP);
    }
  }

  return (
    <section className="group/row w-full">
      <div className="mb-1 flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text tablet:text-xl">
          <span aria-hidden="true" className="h-5 w-1 rounded-full bg-electric" />
          {title}
        </h2>
      </div>
      <div className="relative">
        <div
          ref={scrollerRef}
          role="group"
          aria-label={`${title} — scrollable`}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onScroll={updateScrollState}
          className="scroll-smooth flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 pt-2 [scrollbar-width:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight [&::-webkit-scrollbar]:hidden"
        >
          {movies.map((movie) => (
            <div key={movie.id} className={CARD_CLASS}>
              {renderItem ? renderItem(movie) : <MovieCard movie={movie} />}
            </div>
          ))}
          {endless?.loading
            ? Array.from({ length: LOADING_CARDS }, (_, i) => (
                <div key={`loading-${i}`} className={cx(CARD_CLASS, "flex flex-col gap-2")} aria-hidden="true">
                  <Skeleton className="aspect-[2/3] w-full rounded-xl" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              ))
            : null}
          {endless?.error ? (
            <div
              className={cx(
                CARD_CLASS,
                "flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-panel p-4 text-center",
              )}
            >
              <p className="text-sm text-muted">Couldn&rsquo;t load more.</p>
              <button
                type="button"
                onClick={endless.loadMore}
                className="inline-flex min-h-11 items-center rounded-full border border-border bg-raised px-4 text-xs font-semibold text-text hover:border-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                Try again
              </button>
            </div>
          ) : null}
        </div>
        {endless ? (
          <p role="status" className="sr-only">
            {endless.loading ? `Loading more ${title}…` : ""}
          </p>
        ) : null}

        {/* pt-2 above leaves room for the hover lift; overflow-x clips vertically too. */}
        {/* Desktop only: touch and trackpad users swipe, keyboard users use the arrow keys. */}
        <RowArrow direction="left" visible={canScrollLeft} title={title} onClick={() => scrollPage(-1)} />
        <RowArrow direction="right" visible={canScrollRight} title={title} onClick={() => scrollPage(1)} />
      </div>
    </section>
  );
}

type RowArrowProps = {
  direction: "left" | "right";
  visible: boolean;
  title: string;
  onClick: () => void;
};

function RowArrow({ direction, visible, title, onClick }: RowArrowProps) {
  const left = direction === "left";
  return (
    <div
      className={cx(
        // Edge fade so cut-off posters read as "more this way".
        "pointer-events-none absolute inset-y-0 hidden w-24 items-center desktop:flex",
        left
          ? "left-0 justify-start bg-gradient-to-r from-midnight via-midnight/70 to-transparent"
          : "right-0 justify-end bg-gradient-to-l from-midnight via-midnight/70 to-transparent",
        visible ? "opacity-100" : "opacity-0",
        "transition-opacity duration-200",
      )}
      aria-hidden={!visible}
    >
      <button
        type="button"
        // The row itself is keyboard-scrollable, so these stay out of the Tab order.
        tabIndex={-1}
        aria-label={`Scroll ${title} ${direction}`}
        onClick={onClick}
        disabled={!visible}
        className={cx(
          "pointer-events-auto flex h-11 w-11 -translate-y-6 items-center justify-center rounded-full border border-border bg-navigation/90 text-xl text-text opacity-0 shadow-lg transition hover:border-electric hover:bg-raised group-hover/row:opacity-100 disabled:pointer-events-none",
          left ? "ml-2" : "mr-2",
        )}
      >
        <span aria-hidden="true">{left ? "‹" : "›"}</span>
      </button>
    </div>
  );
}
