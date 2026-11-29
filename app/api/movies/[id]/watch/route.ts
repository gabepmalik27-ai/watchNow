import { NextResponse, type NextRequest } from "next/server";
import { tmdb } from "@/lib/tmdb-ingest";
import { toWatchOptions, type TmdbWatchResponse } from "@/lib/watch-providers";

/** TMDB is asked live; the movie dialog shows a quiet error if this runs out. */
const TMDB_TIMEOUT_MS = 5000;

/**
 * GET /api/movies/:id/watch → WatchOptions for the US.
 * Runs on the server so TMDB_READ_TOKEN never reaches the browser. Availability
 * changes slowly, so the CDN keeps each answer for 6 hours.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) {
    return NextResponse.json({ error: "id must be a positive integer" }, { status: 400 });
  }

  try {
    const raw = await tmdb<TmdbWatchResponse>(
      `/movie/${id}`,
      { append_to_response: "watch/providers,release_dates" },
      AbortSignal.timeout(TMDB_TIMEOUT_MS),
    );
    return NextResponse.json(toWatchOptions(raw, new Date()), {
      headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    // Shows up in Vercel's runtime logs, e.g. "TMDB_READ_TOKEN is not set" or "HTTP 401".
    console.error(`[watch] movie ${id}: ${error instanceof Error ? error.message : String(error)}`);
    return NextResponse.json({ error: "Watch providers unavailable" }, { status: 502 });
  }
}
