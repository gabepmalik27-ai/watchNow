/**
 * Day-based variety shared by the Recommend tile art and the For You
 * rotation. Pure: callers pass "now" in.
 */

const MS_PER_DAY = 86_400_000;

/** Days since the Unix epoch (UTC), so a new day starts at the same moment for everyone. */
export function utcDay(nowMs: number): number {
  return Math.floor(nowMs / MS_PER_DAY);
}

/** A well-mixed 32-bit hash of (day, id): a per-day order that looks random but isn't. */
export function dayHash(day: number, id: number): number {
  let h = Math.imul(day ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(id, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
