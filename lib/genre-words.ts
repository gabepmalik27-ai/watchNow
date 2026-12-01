/**
 * Maps what people type to a catalog genre: "animated" → Animation,
 * "sci-fi" → Science Fiction, "comedies" → Comedy, "horror movies" → Horror.
 * Search uses it to lead with that genre instead of only matching titles.
 * Pure; the caller passes the catalog's genre list.
 */

/** Everyday words for a genre, normalized (lowercase, single spaces, no hyphens). */
const SYNONYMS: Readonly<Record<string, string>> = {
  animated: "Animation",
  anime: "Animation",
  cartoon: "Animation",
  cartoons: "Animation",
  "sci fi": "Science Fiction",
  scifi: "Science Fiction",
  romantic: "Romance",
  "rom com": "Romance",
  romcom: "Romance",
  scary: "Horror",
  funny: "Comedy",
  doc: "Documentary",
  docs: "Documentary",
  musical: "Music",
  musicals: "Music",
  historical: "History",
  kids: "Family",
  "family friendly": "Family",
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/ (movies?|films?)$/, "");
}

/** "comedies" → "comedy", "thrillers" → "thriller"; anything else unchanged. */
function singular(word: string): string {
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** The genre the query names, or null when it's not a genre word. */
export function genreForQuery(query: string, genres: readonly string[]): string | null {
  const q = normalize(query);
  if (!q) return null;
  const byName = new Map(genres.map((g) => [normalize(g), g]));
  const synonym = SYNONYMS[q];
  if (synonym && genres.includes(synonym)) return synonym;
  // Whole words only: a prefix like "west" stays a title search (West Side Story).
  return byName.get(q) ?? byName.get(singular(q)) ?? null;
}
