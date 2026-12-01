"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ForYouResponse, RecommendedMovie } from "@/lib/recommender";
import { rememberMovies } from "@/lib/use-movies-by-ids";

export type EndlessPage<T> = { items: T[]; hasMore: boolean };

/** What MovieRow needs to keep a row going as it's scrolled. */
export type EndlessControls = {
  hasMore: boolean;
  loading: boolean;
  error: boolean;
  loadMore: () => void;
};

type EndlessOptions<T> = {
  /** Shown straight away (server-rendered). Pass a stable array: a new one starts the list over. */
  initial: T[];
  initialHasMore?: boolean;
  /** The page loadMore asks for first; each success moves on by one. */
  firstPage: number;
  fetchPage: (page: number, signal: AbortSignal) => Promise<EndlessPage<T>>;
  idOf: (item: T) => number;
};

type EndlessState<T> = { items: T[]; hasMore: boolean; loading: boolean; error: boolean };

/**
 * A list that grows a page at a time (endless rows). Items already in the
 * list are skipped, so overlapping pages are harmless. One request at a
 * time; a failed page can be retried with loadMore.
 */
export function useEndless<T>({
  initial,
  initialHasMore = true,
  firstPage,
  fetchPage,
  idOf,
}: EndlessOptions<T>): { items: T[] } & EndlessControls {
  const [state, setState] = useState<EndlessState<T>>(() => ({
    items: initial,
    hasMore: initialHasMore,
    loading: false,
    error: false,
  }));
  const nextPage = useRef(firstPage);
  const controller = useRef<AbortController | null>(null);
  // Latest callbacks, so loadMore stays stable for MovieRow.
  const fetchRef = useRef(fetchPage);
  const idRef = useRef(idOf);
  useEffect(() => {
    fetchRef.current = fetchPage;
    idRef.current = idOf;
  });

  // A new initial list (a new user, a refetch) starts over.
  const startedWith = useRef(initial);
  useEffect(() => {
    if (startedWith.current === initial) return;
    startedWith.current = initial;
    controller.current?.abort();
    controller.current = null;
    nextPage.current = firstPage;
    setState({ items: initial, hasMore: initialHasMore, loading: false, error: false });
  }, [initial, initialHasMore, firstPage]);

  useEffect(() => () => controller.current?.abort(), []);

  const loadMore = useCallback(() => {
    if (controller.current) return;
    const ac = new AbortController();
    controller.current = ac;
    const page = nextPage.current;
    setState((s) => ({ ...s, loading: true, error: false }));
    fetchRef
      .current(page, ac.signal)
      .then((result) => {
        if (ac.signal.aborted) return;
        nextPage.current = page + 1;
        setState((s) => {
          const seen = new Set(s.items.map(idRef.current));
          const fresh = result.items.filter((item) => !seen.has(idRef.current(item)));
          return { items: [...s.items, ...fresh], hasMore: result.hasMore, loading: false, error: false };
        });
      })
      .catch(() => {
        if (!ac.signal.aborted) setState((s) => ({ ...s, loading: false, error: true }));
      })
      .finally(() => {
        if (controller.current === ac) controller.current = null;
      });
  }, []);

  return { ...state, loadMore };
}

const recommendedId = (r: RecommendedMovie) => r.movie.id;

async function fetchRecommendationPage(page: number, signal: AbortSignal): Promise<EndlessPage<RecommendedMovie>> {
  const res = await fetch(`/api/recommend?page=${page}`, { signal });
  if (!res.ok) throw new Error(`Recommendations failed: HTTP ${res.status}`);
  const data = (await res.json()) as ForYouResponse;
  rememberMovies(data.results.map((r) => r.movie));
  return { items: data.results, hasMore: data.hasMore };
}

/** The For You list from page 0 (server or Home's first fetch), continuing with /api/recommend?page=1, 2, … */
export function useEndlessRecommendations(first: Pick<ForYouResponse, "results" | "hasMore">) {
  return useEndless({
    initial: first.results,
    initialHasMore: first.hasMore,
    firstPage: 1,
    fetchPage: fetchRecommendationPage,
    idOf: recommendedId,
  });
}
