/**
 * Browse mode (Search with no text): the whole catalog, or one genre, in
 * pages. Shared by the API route, the server catalog query and the client.
 */

export const BROWSE_SORTS = ["popular", "top", "new"] as const;
export type BrowseSort = (typeof BROWSE_SORTS)[number];
export const DEFAULT_BROWSE_SORT: BrowseSort = "popular";

export const BROWSE_SORT_LABELS: Readonly<Record<BrowseSort, string>> = {
  popular: "Popular",
  top: "Top rated",
  new: "Newest",
};

/** Movies per "Show more". */
export const BROWSE_PAGE_SIZE = 40;
/** Pages past this aren't served (40 × 100 = 4,000 movies deep). */
export const BROWSE_MAX_PAGE = 100;
/**
 * "Top rated" needs this many votes, so a 9/10 from a few hundred fans doesn't
 * lead. Home's Top Rated row is the start of this list. Low enough that smaller genres still fill
 * up (Animation 466 movies, Documentary 31); at 300, niche titles led.
 */
export const BROWSE_TOP_RATED_MIN_VOTES = 1000;

/**
 * Orders the endless rows can page through: the browse sorts plus
 * "familiar" (most votes first: the movies people are likeliest to have
 * seen, for Rate). "familiar" isn't offered in Search.
 */
export const ROW_SORTS = [...BROWSE_SORTS, "familiar"] as const;
export type RowSort = (typeof ROW_SORTS)[number];

export function parseRowSort(value: string | null | undefined): RowSort | null {
  return ROW_SORTS.find((sort) => sort === value) ?? null;
}

export function parseBrowseSort(value: string | null | undefined): BrowseSort | null {
  return BROWSE_SORTS.find((sort) => sort === value) ?? null;
}
