"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowseSort, RowSort } from "@/lib/browse";
import { rememberMovies } from "@/lib/use-movies-by-ids";
import type { CatalogMovie } from "@/types/movie";

export type BrowseState = {
  status: "idle" | "loading" | "done" | "error";
  movies: CatalogMovie[];
  hasMore: boolean;
  loadingMore: boolean;
  moreError: boolean;
};

const IDLE: BrowseState = { status: "idle", movies: [], hasMore: false, loadingMore: false, moreError: false };

type BrowsePageResponse = { movies: CatalogMovie[]; hasMore: boolean };

/** One page of /api/browse; the movies are also cached for useMoviesByIds. */
export async function fetchBrowsePage(genre: string | null, sort: RowSort, page: number, signal: AbortSignal) {
  const params = new URLSearchParams({ sort, page: String(page) });
  if (genre) params.set("genre", genre);
  const res = await fetch(`/api/browse?${params}`, { signal });
  if (!res.ok) throw new Error(`Browse failed: HTTP ${res.status}`);
  const data = (await res.json()) as BrowsePageResponse;
  rememberMovies(data.movies);
  return data;
}

/**
 * Pages of /api/browse for one genre (null = everything) and sort. Changing
 * either starts over at page 0; loadMore appends the next page. Disabled
 * (enabled = false) it stays idle and fetches nothing.
 */
export function useBrowse(genre: string | null, sort: BrowseSort, enabled: boolean) {
  const [state, setState] = useState<BrowseState>(IDLE);
  const pageRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    controllerRef.current?.abort();
    if (!enabled) {
      setState(IDLE);
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    pageRef.current = 0;
    setState({ ...IDLE, status: "loading" });
    fetchBrowsePage(genre, sort, 0, controller.signal)
      .then((data) => setState({ ...IDLE, status: "done", movies: data.movies, hasMore: data.hasMore }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ ...IDLE, status: "error" });
      });
    return () => controller.abort();
  }, [genre, sort, enabled]);

  const loadMore = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller || controller.signal.aborted) return;
    const next = pageRef.current + 1;
    setState((s) => ({ ...s, loadingMore: true, moreError: false }));
    fetchBrowsePage(genre, sort, next, controller.signal)
      .then((data) => {
        pageRef.current = next;
        setState((s) => ({ ...s, movies: [...s.movies, ...data.movies], hasMore: data.hasMore, loadingMore: false }));
      })
      .catch(() => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loadingMore: false, moreError: true }));
      });
  }, [genre, sort]);

  return { ...state, loadMore };
}
