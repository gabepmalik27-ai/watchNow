import { describe, expect, it } from "vitest";
import {
  hasAnyWatchOption,
  IN_THEATERS_WINDOW_DAYS,
  serviceName,
  toWatchOptions,
  type TmdbWatchResponse,
} from "@/lib/watch-providers";

const NOW = new Date("2026-11-29T12:00:00.000Z");

function provider(id: number, name: string, priority: number) {
  return { provider_id: id, provider_name: name, logo_path: `/${id}.png`, display_priority: priority };
}

function releases(...dates: [type: number, iso: string][]): TmdbWatchResponse["release_dates"] {
  return {
    results: [
      { iso_3166_1: "GB", release_dates: [{ type: 3, release_date: "2026-11-25T00:00:00.000Z" }] },
      { iso_3166_1: "US", release_dates: dates.map(([type, iso]) => ({ type, release_date: iso })) },
    ],
  };
}

describe("toWatchOptions", () => {
  it("maps the US providers into groups ordered by display priority", () => {
    const options = toWatchOptions(
      {
        "watch/providers": {
          results: {
            US: {
              link: "https://www.themoviedb.org/movie/157336-interstellar/watch?locale=US",
              flatrate: [provider(2303, "Paramount Plus", 20), provider(350, "Apple TV", 8)],
              ads: [provider(73, "Tubi", 5)],
              rent: [provider(2, "Apple TV Store", 3), provider(10, "Amazon Video", 4)],
              buy: [provider(10, "Amazon Video", 4), provider(3, "Google Play", 9)],
            },
            GB: { flatrate: [provider(8, "Netflix", 1)] },
          },
        },
      },
      NOW,
    );

    expect(options).toEqual({
      region: "US",
      link: "https://www.themoviedb.org/movie/157336-interstellar/watch?locale=US",
      in_theaters: false,
      stream: [
        { id: 350, name: "Apple TV", logo_path: "/350.png" },
        { id: 2303, name: "Paramount Plus", logo_path: "/2303.png" },
      ],
      free: [{ id: 73, name: "Tubi", logo_path: "/73.png" }],
      rent_or_buy: [
        { id: 2, name: "Apple TV Store", logo_path: "/2.png" },
        { id: 10, name: "Amazon Video", logo_path: "/10.png" },
        { id: 3, name: "Google Play", logo_path: "/3.png" },
      ],
    });
  });

  it("returns empty groups when TMDB has nothing for the region", () => {
    const options = toWatchOptions({ "watch/providers": { results: {} } }, NOW);
    expect(options).toMatchObject({ link: null, in_theaters: false, stream: [], free: [], rent_or_buy: [] });
    expect(hasAnyWatchOption(options)).toBe(false);
  });

  it("lists every service, with no cap", () => {
    const stores = ["Amazon Video", "Apple TV Store", "Google Play Movies", "YouTube", "Fandango At Home", "Spectrum On Demand", "Plex", "FlixFling"];
    const rent = stores.map((name, i) => provider(i + 1, name, i));
    const options = toWatchOptions({ "watch/providers": { results: { US: { rent } } } }, NOW);
    expect(options.rent_or_buy.map((p) => p.name)).toEqual(stores);
  });

  it("lists different services separately (Netflix and Prime Video)", () => {
    const options = toWatchOptions(
      {
        "watch/providers": {
          results: { US: { flatrate: [provider(8, "Netflix", 1), provider(9, "Amazon Prime Video", 2)] } },
        },
      },
      NOW,
    );
    expect(options.stream.map((p) => p.name)).toEqual(["Netflix", "Amazon Prime Video"]);
  });

  it("collapses plans and channels of one service into one logo (Glass Onion, The Godfather)", () => {
    const options = toWatchOptions(
      {
        "watch/providers": {
          results: {
            US: {
              flatrate: [
                provider(1796, "Netflix Standard with Ads", 3),
                provider(8, "Netflix", 4),
                provider(257, "fuboTV", 1),
                provider(2303, "Paramount Plus Premium", 5),
                provider(2616, "Paramount Plus Essential", 6),
                provider(582, "Paramount+ Amazon Channel", 7),
                provider(633, "Paramount+ Roku Premium Channel", 8),
                provider(1825, "HBO Max Amazon Channel", 2),
                provider(1899, "HBO Max", 9),
                provider(386, "Peacock Premium", 10),
                provider(387, "Peacock Premium Plus", 11),
              ],
            },
          },
        },
      },
      NOW,
    );
    expect(options.stream).toEqual([
      { id: 257, name: "fuboTV", logo_path: "/257.png" },
      // Direct listing wins the logo; the group keeps the best priority (2).
      { id: 1899, name: "HBO Max", logo_path: "/1899.png" },
      { id: 8, name: "Netflix", logo_path: "/8.png" },
      { id: 2303, name: "Paramount Plus", logo_path: "/2303.png" },
      { id: 386, name: "Peacock", logo_path: "/386.png" },
    ]);
  });
});

describe("serviceName", () => {
  it.each([
    ["Netflix Standard with Ads", "Netflix"],
    ["Paramount+ Amazon Channel", "Paramount+"],
    ["AMC+ Roku Premium Channel", "AMC+"],
    ["Peacock Premium Plus", "Peacock"],
    ["Fandango at Home Free", "Fandango at Home Free"],
    ["Apple TV Store", "Apple TV Store"],
  ])("%s → %s", (input, expected) => {
    expect(serviceName(input)).toBe(expected);
  });
});

describe("in theaters", () => {
  it("is true for a recent US theatrical release with no digital release yet", () => {
    const options = toWatchOptions(
      { release_dates: releases([1, "2026-11-16T00:00:00.000Z"], [3, "2026-11-20T00:00:00.000Z"]) },
      NOW,
    );
    expect(options.in_theaters).toBe(true);
    expect(hasAnyWatchOption(options)).toBe(true);
  });

  it("counts limited theatrical releases", () => {
    expect(toWatchOptions({ release_dates: releases([2, "2026-11-01T00:00:00.000Z"]) }, NOW).in_theaters).toBe(true);
  });

  it("is false once the window has passed", () => {
    const old = new Date(NOW.getTime() - (IN_THEATERS_WINDOW_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString();
    expect(toWatchOptions({ release_dates: releases([3, old]) }, NOW).in_theaters).toBe(false);
  });

  it("is false for a release that hasn't happened yet", () => {
    expect(toWatchOptions({ release_dates: releases([3, "2026-12-19T00:00:00.000Z"]) }, NOW).in_theaters).toBe(false);
  });

  it("is false once a digital release follows the theatrical one", () => {
    const raw = { release_dates: releases([3, "2026-10-10T00:00:00.000Z"], [4, "2026-11-14T00:00:00.000Z"]) };
    expect(toWatchOptions(raw, NOW).in_theaters).toBe(false);
  });

  it("counts a re-release even when an older digital release exists", () => {
    const raw = {
      release_dates: releases(
        [3, "2014-11-07T00:00:00.000Z"],
        [4, "2015-03-31T00:00:00.000Z"],
        [3, "2026-11-06T00:00:00.000Z"],
      ),
    };
    expect(toWatchOptions(raw, NOW).in_theaters).toBe(true);
  });

  it("ignores other countries", () => {
    const raw: TmdbWatchResponse = {
      release_dates: { results: [{ iso_3166_1: "GB", release_dates: [{ type: 3, release_date: "2026-11-25T00:00:00.000Z" }] }] },
    };
    expect(toWatchOptions(raw, NOW).in_theaters).toBe(false);
  });
});
