"use client";

import type { ReactNode } from "react";
import { MovieRow } from "@/components/movie/MovieRow";
import type { RowSort } from "@/lib/browse";
import { fetchBrowsePage } from "@/lib/use-browse";
import { useEndless } from "@/lib/use-endless";
import type { CatalogMovie } from "@/types/movie";

type EndlessCatalogRowProps = {
  title: string;
  /** The first movies of this genre/sort, rendered on the server. Pass a stable array. */
  initial: CatalogMovie[];
  /** Which /api/browse list the row continues with (null genre = every movie). */
  genre: string | null;
  sort: RowSort;
  /**
   * The /api/browse page to load first (default 0). When `initial` is
   * exactly the first page(s), start after them to skip re-fetching.
   */
  firstPage?: number;
  /** Hide some movies (e.g. Rate leaves out ones already watched). */
  filter?: (movie: CatalogMovie) => boolean;
  renderItem?: (movie: CatalogMovie) => ReactNode;
};

const movieId = (movie: CatalogMovie) => movie.id;

/**
 * A MovieRow that keeps going: as its end comes into view it adds the next
 * /api/browse page for the same genre and sort. Pages that overlap
 * `initial` are fine (repeats are skipped).
 */
export function EndlessCatalogRow({
  title,
  initial,
  genre,
  sort,
  firstPage = 0,
  filter,
  renderItem,
}: EndlessCatalogRowProps) {
  const { items, ...endless } = useEndless({
    initial,
    firstPage,
    fetchPage: async (page, signal) => {
      const { movies, hasMore } = await fetchBrowsePage(genre, sort, page, signal);
      return { items: movies, hasMore };
    },
    idOf: movieId,
  });
  const movies = filter ? items.filter(filter) : items;
  return <MovieRow title={title} movies={movies} renderItem={renderItem} endless={endless} />;
}
