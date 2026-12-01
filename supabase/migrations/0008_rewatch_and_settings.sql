-- WatchNow: the rewatch list and the "movies I've already seen" setting.
-- Rerunnable; paste the whole file into the SQL editor.

-- ─── Rewatch list ───────────────────────────────────────────────────────────
-- A watched movie may now be on the watchlist: that's the rewatch list
-- (on_watchlist and watched). The watchlist proper is on_watchlist and not
-- watched. "A rated movie is always watched" (0003) still holds.
alter table public.user_movies
  drop constraint if exists user_movies_watched_not_on_watchlist;

-- ─── Settings ───────────────────────────────────────────────────────────────
-- Settings → Browsing: hide movies the user has watched from Home's rows and
-- Search's browse grids. profiles already lets users read and update only
-- their own row (0002).
alter table public.profiles
  add column if not exists hide_seen boolean not null default false;
