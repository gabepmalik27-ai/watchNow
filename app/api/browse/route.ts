import { NextResponse, type NextRequest } from "next/server";
import { BROWSE_MAX_PAGE, DEFAULT_BROWSE_SORT, ROW_SORTS, parseRowSort } from "@/lib/browse";
import { browseMovies, getGenres } from "@/lib/catalog";

/**
 * GET /api/browse?genre=Animation&sort=popular&page=0 → { movies, hasMore }:
 * one page (BROWSE_PAGE_SIZE) of Search's browse mode. genre is optional
 * (omitted = the whole catalog); sort is popular | top | new | familiar
 * (default popular). Home's and Rate's endless rows page through it too.
 * Catalog data only, read with the anon key.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const genre = (params.get("genre") ?? "").trim() || null;
  const sortParam = params.get("sort");
  const sort = sortParam === null ? DEFAULT_BROWSE_SORT : parseRowSort(sortParam);
  const page = Number(params.get("page") ?? "0");

  if (sort === null) return badRequest(`sort must be one of ${ROW_SORTS.join(", ")}`);
  if (!Number.isInteger(page) || page < 0 || page > BROWSE_MAX_PAGE) {
    return badRequest(`page must be an integer from 0 to ${BROWSE_MAX_PAGE}`);
  }

  try {
    if (genre !== null && !(await getGenres()).includes(genre)) return badRequest("Unknown genre");
    const result = await browseMovies({ genre, sort, page });
    return NextResponse.json(result, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  } catch {
    return NextResponse.json({ error: "Catalog unavailable" }, { status: 500 });
  }
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}
