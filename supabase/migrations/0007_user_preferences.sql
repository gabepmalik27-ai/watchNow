-- WatchNow stated preferences: one row per user with the genres, people and
-- movie types they say they like (lib/recommender/preferences.ts). The
-- recommender reads it with the user's session, so RLS limits every user to
-- their own row. Rerunnable; paste the whole file into the SQL editor.

create table if not exists public.user_preferences (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  liked_genres       text[] not null default '{}' check (cardinality(liked_genres) <= 20),
  disliked_genres    text[] not null default '{}' check (cardinality(disliked_genres) <= 20),
  favorite_directors text[] not null default '{}' check (cardinality(favorite_directors) <= 20),
  favorite_actors    text[] not null default '{}' check (cardinality(favorite_actors) <= 20),
  -- Keep in sync with MOVIE_TYPES in lib/recommender/constants.ts.
  movie_types        text[] not null default '{}' check (
    movie_types <@ array[
      'Feel-good', 'Mind-bending', 'True stories', 'Superhero', 'Dark comedy',
      'Coming-of-age', 'Heist & crime', 'Dystopian', 'Animated', 'Book adaptations'
    ]::text[]
  ),
  updated_at         timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

grant select, insert, update, delete on public.user_preferences to authenticated;

drop policy if exists "Users can read their own preferences" on public.user_preferences;
create policy "Users can read their own preferences"
  on public.user_preferences for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own preferences" on public.user_preferences;
create policy "Users can insert their own preferences"
  on public.user_preferences for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own preferences" on public.user_preferences;
create policy "Users can update their own preferences"
  on public.user_preferences for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own preferences" on public.user_preferences;
create policy "Users can delete their own preferences"
  on public.user_preferences for delete
  to authenticated
  using ((select auth.uid()) = user_id);
