/**
 * One accent per genre, so a genre is the same color in every chart. Every
 * value is at least 3:1 against --panel (#0A1A29), as WCAG asks of
 * graphics; the label next to each bar still carries the meaning, so color
 * is never the only cue.
 */
const GENRE_COLORS: Readonly<Record<string, string>> = {
  Action: "#FF7A6B",
  Adventure: "#FF9F43",
  Animation: "#F472B6",
  Comedy: "#4CC38A",
  Crime: "#9B7BFF",
  Documentary: "#7DD3FC",
  Drama: "#2F7BFF",
  Family: "#86EFAC",
  Fantasy: "#C084FC",
  History: "#D6A76C",
  Horror: "#EF4444",
  Music: "#F9A8D4",
  Mystery: "#818CF8",
  Romance: "#FB7185",
  "Science Fiction": "#2EC4B6",
  Thriller: "#A78BFA",
  War: "#A3A3A3",
  Western: "#E0A060",
};

/** Fallbacks for genres not listed above, picked deterministically from the name. */
const FALLBACK = ["#67A1FF", "#2EC4B6", "#9B7BFF", "#FF9F43", "#4CC38A"];

export function genreColor(genre: string): string {
  const known = GENRE_COLORS[genre];
  if (known) return known;
  let hash = 0;
  for (const ch of genre) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[hash % FALLBACK.length];
}
