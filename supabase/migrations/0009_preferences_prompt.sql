-- WatchNow: remembers "Not now" on the preferences prompt (Home and For You),
-- so it stays hidden once dismissed. Saving any preference hides it too.
-- profiles already lets users read and update only their own row (0002).
-- Rerunnable; paste the whole file into the SQL editor.
alter table public.profiles
  add column if not exists preferences_prompt_dismissed boolean not null default false;
