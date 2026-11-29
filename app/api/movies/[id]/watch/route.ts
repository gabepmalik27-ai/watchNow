import { NextResponse, type NextRequest } from "next/server";
import { HttpError, tmdb } from "@/lib/tmdb-ingest";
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
    const reason = failureReason(error);
    // Shows up in Vercel's runtime logs, e.g. "TMDB_READ_TOKEN is not set" or "HTTP 401".
    console.error(`[watch] movie ${id}: ${reason}: ${error instanceof Error ? error.message : String(error)}`);
    if (reason === "not_found") {
      return NextResponse.json({ error: "Movie not found on TMDB", reason }, { status: 404 });
    }
    // `reason` names the failure (never the token), so a deployment's config
    // can be checked with one request instead of reading its logs.
    return NextResponse.json({ error: "Watch providers unavailable", reason }, { status: 502 });
  }
}

type FailureReason = "missing_token" | "tmdb_unauthorized" | "not_found" | "timeout" | "tmdb_error";

function failureReason(error: unknown): FailureReason {
  if (error instanceof HttpError) {
    if (error.status === 401 || error.status === 403) return "tmdb_unauthorized";
    if (error.status === 404) return "not_found";
    return "tmdb_error";
  }
  if (error instanceof Error) {
    if (error.message.includes("TMDB_READ_TOKEN is not set")) return "missing_token";
    if (error.name === "TimeoutError" || error.name === "AbortError") return "timeout";
  }
  return "tmdb_error";
}
