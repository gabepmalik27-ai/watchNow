/**
 * "Where to watch": maps TMDB's watch/providers (JustWatch data) and
 * release_dates responses to the small shape the movie dialog renders.
 * Pure: no fetching, and "now" is passed in. The route handler
 * (app/api/movies/[id]/watch/route.ts) does the fetch.
 */

/** Availability is shown for one country. */
export const WATCH_REGION = "US";

/** A US theatrical release at most this many days old counts as "in theaters". */
export const IN_THEATERS_WINDOW_DAYS = 60;

/** Logos shown per group; the TMDB link lists the rest. */
export const MAX_PROVIDERS_PER_GROUP = 6;

/** TMDB release_dates types. */
const RELEASE_THEATRICAL_LIMITED = 2;
const RELEASE_THEATRICAL = 3;
const RELEASE_DIGITAL = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

export type WatchProvider = {
  id: number;
  name: string;
  logo_path: string | null;
};

export type WatchOptions = {
  region: typeof WATCH_REGION;
  /** TMDB's where-to-watch page for this movie and region (outbound). */
  link: string | null;
  in_theaters: boolean;
  /** Included with a subscription. */
  stream: WatchProvider[];
  /** Free, with or without ads. */
  free: WatchProvider[];
  /** Rent or buy, deduplicated (most stores offer both). */
  rent_or_buy: WatchProvider[];
};

type TmdbProvider = {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority: number;
};

type TmdbRegionProviders = {
  link?: string;
  flatrate?: TmdbProvider[];
  free?: TmdbProvider[];
  ads?: TmdbProvider[];
  rent?: TmdbProvider[];
  buy?: TmdbProvider[];
};

/** The fields of /movie/{id}?append_to_response=watch/providers,release_dates we read. */
export type TmdbWatchResponse = {
  "watch/providers"?: { results?: Record<string, TmdbRegionProviders | undefined> };
  release_dates?: {
    results?: { iso_3166_1: string; release_dates: { type: number; release_date: string }[] }[];
  };
};

export function toWatchOptions(raw: TmdbWatchResponse, now: Date): WatchOptions {
  const region = raw["watch/providers"]?.results?.[WATCH_REGION];
  return {
    region: WATCH_REGION,
    link: region?.link ?? null,
    in_theaters: isInTheaters(raw, now),
    stream: providerGroup(region?.flatrate),
    free: providerGroup(region?.free, region?.ads),
    rent_or_buy: providerGroup(region?.rent, region?.buy),
  };
}

export function hasAnyWatchOption(options: WatchOptions): boolean {
  return (
    options.in_theaters ||
    options.stream.length > 0 ||
    options.free.length > 0 ||
    options.rent_or_buy.length > 0
  );
}

/** Merges lists, keeps each provider once, orders by TMDB's display priority, caps the count. */
function providerGroup(...lists: (TmdbProvider[] | undefined)[]): WatchProvider[] {
  const byId = new Map<number, TmdbProvider>();
  for (const provider of lists.flatMap((list) => list ?? [])) {
    const seen = byId.get(provider.provider_id);
    if (!seen || provider.display_priority < seen.display_priority) {
      byId.set(provider.provider_id, provider);
    }
  }
  return [...byId.values()]
    .sort((a, b) => a.display_priority - b.display_priority || a.provider_id - b.provider_id)
    .slice(0, MAX_PROVIDERS_PER_GROUP)
    .map((provider) => ({
      id: provider.provider_id,
      name: provider.provider_name,
      logo_path: provider.logo_path,
    }));
}

/**
 * In theaters when the latest US theatrical release (re-releases count) is
 * within the window and no digital release has come out since it.
 */
function isInTheaters(raw: TmdbWatchResponse, now: Date): boolean {
  const us = raw.release_dates?.results?.find((entry) => entry.iso_3166_1 === WATCH_REGION);
  if (!us) return false;
  const nowMs = now.getTime();
  const released = us.release_dates
    .map((release) => ({ type: release.type, at: Date.parse(release.release_date) }))
    .filter((release) => Number.isFinite(release.at) && release.at <= nowMs);

  const theatrical = released
    .filter((release) => release.type === RELEASE_THEATRICAL || release.type === RELEASE_THEATRICAL_LIMITED)
    .map((release) => release.at);
  if (theatrical.length === 0) return false;
  const latestTheatrical = Math.max(...theatrical);
  if (nowMs - latestTheatrical > IN_THEATERS_WINDOW_DAYS * DAY_MS) return false;

  return !released.some((release) => release.type === RELEASE_DIGITAL && release.at >= latestTheatrical);
}
