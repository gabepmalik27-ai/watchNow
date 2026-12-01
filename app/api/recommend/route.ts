import { NextResponse, type NextRequest } from "next/server";
import {
  getContextRecommendations,
  getForYouRecommendations,
} from "@/lib/recommendations";
import type { RecommendContext } from "@/lib/recommender";
import {
  DISCOVERY_MAX,
  DISCOVERY_MIN,
  EXPERIENCES,
  FOR_YOU_MAX_PAGE,
  MIN_RATINGS,
  MOODS,
  RECOMMEND_MAX_RESULTS,
  RECOMMEND_RESULT_COUNT,
  TIMES,
} from "@/lib/recommender/constants";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * GET /api/recommend?page=N → one page of the signed-in user's endless For
 * You list, with hasMore (Home's row and For You's "More Picks"). page is
 * optional, 0 to FOR_YOU_MAX_PAGE (default 0).
 */
export async function GET(request: NextRequest) {
  const page = Number(request.nextUrl.searchParams.get("page") ?? "0");
  if (!Number.isInteger(page) || page < 0 || page > FOR_YOU_MAX_PAGE) {
    return badRequest(`page must be an integer from 0 to ${FOR_YOU_MAX_PAGE}`);
  }
  try {
    const result = await getForYouRecommendations(page);
    if (!result) return unauthorized();
    return NextResponse.json(result, { headers: NO_STORE });
  } catch {
    return serverError();
  }
}

/**
 * POST /api/recommend { mood, experience, time, discovery, minRating?, count? } → the
 * Recommend page's results. mood is a list of moods to blend and time a
 * list of runtime bands (any of them fits); each also takes a single value
 * or null. count is 10, 20 or 30 (default 10); scoring is
 * deterministic, so a larger count extends the same list.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Body must be JSON");
  }
  const context = parseContext(body);
  const count = parseCount(body);
  if (!context || count === null) {
    return badRequest(
      `Expected { mood: [${MOODS.join("|")}, …]|${MOODS.join("|")}|null, experience: ${EXPERIENCES.join("|")}|null, time: [${TIMES.join("|")}, …]|${TIMES.join("|")}|null, discovery: ${DISCOVERY_MIN}–${DISCOVERY_MAX}, minRating?: ${MIN_RATINGS.join("|")}|null, count?: a multiple of ${RECOMMEND_RESULT_COUNT} up to ${RECOMMEND_MAX_RESULTS} }`,
    );
  }
  try {
    const result = await getContextRecommendations(context, count);
    if (!result) return unauthorized();
    return NextResponse.json(result, { headers: NO_STORE });
  } catch {
    return serverError();
  }
}

function oneOf<T extends string>(options: readonly T[], value: unknown): T | null | undefined {
  if (value === null || value === undefined) return null;
  return options.find((option) => option === value);
}

/** A list of options (each known, at most one of each), one option, or null/[] for none. */
function parseList<T extends string>(options: readonly T[], value: unknown): T[] | null | undefined {
  if (!Array.isArray(value)) {
    const one = oneOf(options, value);
    return one === undefined ? undefined : one === null ? null : [one];
  }
  if (value.length > options.length) return undefined;
  const list: T[] = [];
  for (const item of value) {
    const option = options.find((o) => o === item);
    if (option === undefined || list.includes(option)) return undefined;
    list.push(option);
  }
  return list.length === 0 ? null : list;
}

function parseContext(body: unknown): RecommendContext | null {
  if (typeof body !== "object" || body === null) return null;
  const input = body as Record<string, unknown>;
  const mood = parseList(MOODS, input.mood);
  const experience = oneOf(EXPERIENCES, input.experience);
  const time = parseList(TIMES, input.time);
  const minRating = oneOf(MIN_RATINGS, input.minRating);
  const discovery = input.discovery;
  if (mood === undefined || experience === undefined || time === undefined || minRating === undefined) {
    return null;
  }
  if (
    typeof discovery !== "number" ||
    !Number.isFinite(discovery) ||
    discovery < DISCOVERY_MIN ||
    discovery > DISCOVERY_MAX
  ) {
    return null;
  }
  return { mood, experience, time, discovery, minRating };
}

/** count: optional; a multiple of RECOMMEND_RESULT_COUNT up to RECOMMEND_MAX_RESULTS. */
function parseCount(body: unknown): number | null {
  const count = (body as Record<string, unknown>)?.count;
  if (count === undefined) return RECOMMEND_RESULT_COUNT;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < RECOMMEND_RESULT_COUNT ||
    count > RECOMMEND_MAX_RESULTS ||
    count % RECOMMEND_RESULT_COUNT !== 0
  ) {
    return null;
  }
  return count;
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE });
}

function unauthorized() {
  return NextResponse.json({ error: "Sign in to get recommendations" }, { status: 401, headers: NO_STORE });
}

function serverError() {
  return NextResponse.json({ error: "Recommendations are unavailable" }, { status: 500, headers: NO_STORE });
}
