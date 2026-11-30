import { NextResponse, type NextRequest } from "next/server";
import { parsePreferences } from "@/lib/preference-options";
import { getEditablePreferences, saveUserPreferences } from "@/lib/recommendations";

const NO_STORE = { "Cache-Control": "private, no-store" };

/** GET /api/preferences → the signed-in user's stated preferences and the editor's options. */
export async function GET() {
  try {
    const result = await getEditablePreferences();
    if (!result) return NextResponse.json({ error: "Sign in to edit preferences." }, { status: 401, headers: NO_STORE });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error("[preferences] load failed", error);
    return NextResponse.json({ error: "Couldn't load your preferences." }, { status: 500, headers: NO_STORE });
  }
}

/** PUT /api/preferences { liked_genres, disliked_genres, favorite_directors, favorite_actors, movie_types } */
export async function PUT(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const preferences = parsePreferences(body);
  if (!preferences) {
    return NextResponse.json({ error: "Invalid preferences." }, { status: 400, headers: NO_STORE });
  }
  try {
    const saved = await saveUserPreferences(preferences);
    if (!saved) return NextResponse.json({ error: "Sign in to edit preferences." }, { status: 401, headers: NO_STORE });
    return NextResponse.json({ preferences }, { headers: NO_STORE });
  } catch (error) {
    console.error("[preferences] save failed", error);
    return NextResponse.json({ error: "Couldn't save your preferences." }, { status: 500, headers: NO_STORE });
  }
}
