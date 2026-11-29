"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { tmdbImageLoader } from "@/lib/tmdb-image";
import { hasAnyWatchOption, type WatchOptions, type WatchProvider } from "@/lib/watch-providers";

/** In-memory only (cleared on reload), so reopening a movie doesn't refetch. */
const cache = new Map<number, WatchOptions>();

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; options: WatchOptions };

type WhereToWatchProps = { movieId: number; title: string };

/**
 * Where a movie can be watched (outside WatchNow), shown under the poster in the
 * movie dialog. Logos are labeled images, not buttons; the only control is an
 * outbound link to TMDB's where-to-watch page.
 */
export function WhereToWatch({ movieId, title }: WhereToWatchProps) {
  const [state, setState] = useState<State>(() => initialState(movieId));
  const [shownId, setShownId] = useState(movieId);
  if (shownId !== movieId) {
    setShownId(movieId);
    setState(initialState(movieId));
  }

  useEffect(() => {
    if (cache.has(movieId)) return;
    const controller = new AbortController();
    fetch(`/api/movies/${movieId}/watch`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<WatchOptions>;
      })
      .then((options) => {
        cache.set(movieId, options);
        setState({ status: "ready", options });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [movieId]);

  return (
    <section aria-labelledby="where-to-watch-heading" aria-busy={state.status === "loading"} className="flex flex-col gap-2">
      <h3 id="where-to-watch-heading" className="text-sm font-semibold text-text">
        Where to watch
      </h3>
      <Body state={state} title={title} />
    </section>
  );
}

function initialState(movieId: number): State {
  const cached = cache.get(movieId);
  return cached ? { status: "ready", options: cached } : { status: "loading" };
}

function Body({ state, title }: { state: State; title: string }) {
  if (state.status === "loading") {
    return (
      <div className="flex gap-2">
        <Skeleton className="h-11 w-11" />
        <Skeleton className="h-11 w-11" />
        <Skeleton className="h-11 w-11" />
      </div>
    );
  }
  if (state.status === "error") {
    return <p className="text-xs text-muted">Couldn&rsquo;t load streaming options.</p>;
  }

  const { options } = state;
  if (!hasAnyWatchOption(options)) {
    return <p className="text-xs text-muted">Not available to stream, rent or buy in the US right now.</p>;
  }
  const onlyInTheaters =
    options.in_theaters && options.stream.length + options.free.length + options.rent_or_buy.length === 0;

  return (
    <div className="flex flex-col gap-2">
      {options.in_theaters ? (
        <div className="flex flex-col gap-2">
          <p className="inline-flex min-h-8 w-fit items-center rounded-full border border-electric bg-raised px-2 text-xs font-semibold text-text">
            In theaters
          </p>
          {onlyInTheaters ? (
            <p className="text-xs text-muted">Only in theaters right now. Not streaming or for rent yet.</p>
          ) : null}
        </div>
      ) : null}
      <ProviderGroup label="Stream" providers={options.stream} />
      <ProviderGroup label="Free" providers={options.free} />
      <ProviderGroup label="Rent or buy" providers={options.rent_or_buy} />
      {options.link ? (
        <a
          href={options.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`All watch options for ${title} on TMDB (opens in a new tab)`}
          className="inline-flex min-h-11 w-fit items-center rounded px-1 text-xs font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
        >
          All options <span aria-hidden="true">&nbsp;↗</span>
        </a>
      ) : null}
      <p className="text-xs text-muted">Data from JustWatch</p>
    </div>
  );
}

function ProviderGroup({ label, providers }: { label: string; providers: WatchProvider[] }) {
  if (providers.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">{label}</p>
      <ul aria-label={label} className="flex flex-wrap gap-2">
        {providers.map((provider) => (
          <li key={provider.id} title={provider.name}>
            {provider.logo_path ? (
              <Image
                loader={tmdbImageLoader}
                src={provider.logo_path}
                alt={provider.name}
                width={44}
                height={44}
                className="h-11 w-11 rounded-lg border border-border"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-raised text-xs font-semibold text-text">
                <span aria-hidden="true">{provider.name.slice(0, 2)}</span>
                <span className="sr-only">{provider.name}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
