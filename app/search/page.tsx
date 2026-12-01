import { Suspense } from "react";
import { parseBrowseSort } from "@/lib/browse";
import { getGenres } from "@/lib/catalog";
import { SearchClient } from "./search-client";

// Genre list changes only when the catalog is reseeded.
export const revalidate = 86400;

/** Matches the /api/search cap, so a pasted-in huge ?q can't turn into a 400. */
const MAX_QUERY_LENGTH = 100;

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[]; genre?: string | string[]; sort?: string | string[] }>;
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q, genre, sort } = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const initialQuery = first(q)?.slice(0, MAX_QUERY_LENGTH) ?? "";
  const genres = await getGenres();
  // Browse links from Home ("See all"): /search?genre=Comedy, /search?sort=new. Unknown values are ignored.
  const initialGenre = genres.find((g) => g === first(genre)) ?? null;
  const initialSort = parseBrowseSort(first(sort));
  return (
    // useSearchParams (in SearchClient) needs a Suspense boundary.
    <Suspense fallback={null}>
      <SearchClient genres={genres} initialQuery={initialQuery} initialGenre={initialGenre} initialSort={initialSort} />
    </Suspense>
  );
}
