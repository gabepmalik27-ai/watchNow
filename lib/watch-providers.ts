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

/**
 * JustWatch lists each plan and reseller of a service as its own provider
 * ("Netflix Standard with Ads", "Paramount Plus Essential", "HBO Max Amazon
 * Channel"). These suffixes are stripped so each service appears once.
 */
const PLAN_OR_CHANNEL_SUFFIX =
  /\s+(?:amazon channel|roku premium channel|apple tv channel|standard with ads|basic with ads|with ads|premium plus|premium|essential)$/i;

/** "Paramount+ Amazon Channel" → "Paramount+"; "Netflix Standard with Ads" → "Netflix". */
export function serviceName(providerName: string): string {
  let name = providerName.trim();
  for (let stripped = name.replace(PLAN_OR_CHANNEL_SUFFIX, ""); stripped !== name; ) {
    name = stripped;
    stripped = name.replace(PLAN_OR_CHANNEL_SUFFIX, "");
  }
  return name;
}

/** "Paramount+" and "Paramount Plus" are the same service. */
function serviceKey(providerName: string): string {
  return serviceName(providerName).toLowerCase().replace(/\+/g, " plus").replace(/\s+/g, " ").trim();
}

/**
 * Merges lists and keeps each service once, ordered by TMDB's display
 * priority. Within a service, the direct listing ("HBO Max") wins over a
 * plan or channel ("HBO Max Amazon Channel"), then the higher priority.
 */
function providerGroup(...lists: (TmdbProvider[] | undefined)[]): WatchProvider[] {
  const byService = new Map<string, { best: TmdbProvider; priority: number }>();
  for (const provider of lists.flatMap((list) => list ?? [])) {
    const key = serviceKey(provider.provider_name);
    const seen = byService.get(key);
    if (!seen) {
      byService.set(key, { best: provider, priority: provider.display_priority });
      continue;
    }
    seen.priority = Math.min(seen.priority, provider.display_priority);
    const isDirect = (p: TmdbProvider) => serviceName(p.provider_name) === p.provider_name.trim();
    if (
      (isDirect(provider) && !isDirect(seen.best)) ||
      (isDirect(provider) === isDirect(seen.best) && provider.display_priority < seen.best.display_priority)
    ) {
      seen.best = provider;
    }
  }
  return [...byService.values()]
    .sort((a, b) => a.priority - b.priority || a.best.provider_id - b.best.provider_id)
    .map(({ best }) => ({
      id: best.provider_id,
      name: serviceName(best.provider_name),
      logo_path: best.logo_path,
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
