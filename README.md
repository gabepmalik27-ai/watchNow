# WatchNow

WatchNow helps you decide what to watch. Rate movies you've seen, tell it what you like, and it recommends what to watch next: a personal **For You** list, a **Recommend** page tuned to tonight's mood, time and company, and **where to stream** each pick. You don't watch movies inside WatchNow; it links out to the services that have them.

Started as a CSC 371 project at Wake Forest.

## Features

- **Home**: endless rows (Trending Now, New Releases, Top Rated and one per genre) and a "Recommended for you" row once you're signed in.
- **Search**: by title, director or actor, typo-tolerant, plus browsing by genre (Popular / Top rated / Newest). Titles missing from the catalog are imported from TMDB on the fly.
- **Rate**: quick 1–10 ratings with labels, "watched but unrated", a watchlist and a separate rewatch list.
- **For You**: your recommendations with a reason for each, your stats, watchlist, rewatch list and **Preferences** (genres, movie types, directors and actors you like or would skip).
- **Recommend**: pick moods (mix as many as you like), movie lengths, the kind of watch, a minimum rating and how adventurous to be; get tonight's pick plus alternatives.
- **Settings**: display name, and whether to hide movies you've already seen.
- **Accounts**: email and password sign-in, with password reset.

How the recommender works (content-based, deterministic, no AI calls) is documented in [`docs/RECOMMENDER.md`](docs/RECOMMENDER.md).

## Stack

- Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4
- Supabase: Postgres for the catalog and user data (row-level security on every user table), and Auth
- TMDB API for movie data, posters and where-to-watch (JustWatch data via TMDB)
- Vitest for unit tests; deployed on Vercel

## Running locally

Requires Node 20+.

```bash
git clone https://github.com/gabepmalik27-ai/watchNow.git
cd watchNow
npm install
cp .env.example .env.local   # then fill in the four values (see .env.example)
npm run check-env            # verifies names/format and connectivity
npm run dev                  # http://localhost:3000
```

### First-time database setup

1. Run every file in `supabase/migrations/` **in order** (`0001` … `0009`) in the Supabase SQL editor. Paste each file's contents, not its name (on macOS, `pbcopy < supabase/migrations/0001_movies.sql` copies it). All of them are safe to rerun.
2. Seed the catalog: `npm run seed -- --limit 100` for a quick test, then `npm run seed` for the full catalog. Reruns are safe (rows are upserted by TMDB id).

When a PR adds a migration, run it in Supabase before (or right after) merging it, or the features that need it fail with a "Couldn't save" message.

### Supabase settings

- **Authentication → Sign In / Providers → Email → "Confirm email" must stay OFF** for now. Sign-up expects a session straight away; with confirmation on, new accounts get "no session came back" and can't sign in until they confirm.
- **Authentication → URL Configuration → Redirect URLs** must include `/auth/confirm**` for every origin you use (for example `http://localhost:3000/auth/confirm**` and the production domain). Password-reset emails link there.
- Supabase's built-in email sender is for testing only (heavily rate-limited). Set up custom SMTP under Authentication → Emails before real users rely on password reset.
- Free Supabase projects pause after a week without traffic; unpause it from the dashboard if the app suddenly can't load the catalog.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |
| `npm run check-env` | Checks `.env.local` and that Supabase and TMDB are reachable |
| `npm run seed` | Loads or refreshes the movie catalog from TMDB |
| `npm run eval` | Offline recommender evaluation on test personas (compare before and after any scoring change) |
| `npm run check-search` | Search acceptance cases against the live catalog |
| `npm run measure` | Catalog vote-count measurements used to tune seeding |

Before opening a PR, run `npx tsc --noEmit`, `npm run lint` and `npm test`.

## Project layout

```
app/              pages and API routes (App Router)
components/       shared UI (layout, movie cards and dialogs, form controls)
lib/              data access, auth and user state, hooks
lib/recommender/  scoring as pure functions, with every weight in constants.ts
supabase/         SQL migrations
scripts/          seeding, evaluation and checks (run with tsx)
types/            the data contract (movie.ts) and generated DB types
docs/             design spec and recommender write-up
```

`CLAUDE.md` holds the project rules (design tokens, accessibility requirements, hard rules such as "no play buttons" and 1–10 ratings) and the team task list.

## Search

All matching and ranking is one Postgres function, `search_catalog` (`supabase/migrations/0005_search.sql`, reading normalized columns precomputed by `0006_search_precompute.sql`), called through `supabase.rpc` by `lib/catalog.ts`. Titles, directors and cast are normalized (lowercase, accents and punctuation dropped, so "amelie" finds Amélie and "spider man" finds Spider-Man). A movie takes its best tier: exact title, title prefix, title word-start, title contains (3+ characters only), director word-start, cast word-start. Ties break on vote count. People searches return their movies with a "Directed by" / "Stars" hint. Only when nothing matches does a trigram-similarity fallback (threshold 0.3) offer close matches for typos.

`npm run check-search` runs the acceptance cases against the live catalog with the anon key. **Run migrations 0005 and 0006 in the Supabase SQL editor before deploying**, or search will fail (0006 keeps it under the anon statement timeout at catalog sizes past ~5,000).

## Import on search miss

If a search of 3+ characters finds nothing, or only typo guesses, `/api/search` asks TMDB (`lib/catalog-admin.ts`), saves up to 5 films with 20+ votes to `public.movies` permanently, and returns them in the same response. It has a 4 second budget and never fails the search. A query that imports nothing is remembered for 10 minutes, and identical concurrent requests share one TMDB call; both caches are per serverless instance and best-effort. Responses where an import was attempted are `no-store` and carry `x-watchnow-imported: <n>`. This is the only app code that uses `SUPABASE_SERVICE_ROLE_KEY`, so **Vercel needs both `SUPABASE_SERVICE_ROLE_KEY` and `TMDB_READ_TOKEN` as server-only environment variables** (Production and Preview).

## Team

- [gabepmalik27-ai](https://github.com/gabepmalik27-ai)
- [matthewj29-hills](https://github.com/matthewj29-hills)
- [gdangles](https://github.com/gdangles)

## How we work

- `main` is protected: every change goes through a pull request (no direct pushes, force-pushes or deleting it).
- Work on a branch: `git switch -c your-name/what-youre-doing`.
- Push it, open a PR, run the checks above, then merge.
- Pull `main` before starting anything new: `git switch main && git pull`.

## Secrets

Never commit API keys. Put them in `.env.local` (gitignored); `.env.example` lists the names. `SUPABASE_SERVICE_ROLE_KEY` and `TMDB_READ_TOKEN` are server-only: never import them into client code or give them a `NEXT_PUBLIC_` prefix. Vercel needs all four variables (Production and Preview).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data comes from JustWatch via TMDB.
