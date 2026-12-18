# Developing WatchNow

Setup, settings and conventions for working on WatchNow. For what the app is and does, see the [README](../README.md).

## Local setup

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

1. Run every file in `supabase/migrations/` **in order** (`0001` … `0009`) in the Supabase SQL editor. Paste each file's contents, not its name. All of them are safe to rerun.
2. Seed the catalog: `npm run seed -- --limit 100` for a quick test, then `npm run seed` for the full catalog. Reruns are safe (rows are upserted by TMDB id).

### When a pull request adds a migration

Run the new file in the Supabase SQL editor before or right after merging. The code deploys automatically, but the database doesn't: until the migration runs, any feature that uses it fails on the live site. (This is what broke "Try the demo" at first: `0009` had never been run.)

## Supabase settings

- **Authentication → Sign In / Providers → "Allow anonymous sign-ins" must be ON.** The **Try the demo** button uses it; with it off, the button says "The demo isn't available right now."
- **Authentication → Sign In / Providers → Email → "Confirm email" must stay OFF** for now. Sign-up expects a session straight away; with confirmation on, new accounts can't sign in until they confirm.
- Free Supabase projects pause after a week without traffic. If the app suddenly can't load the catalog, unpause the project from the dashboard.

## Secrets

Never commit API keys. Put them in `.env.local` (gitignored); `.env.example` lists the names.

- `SUPABASE_SERVICE_ROLE_KEY` and `TMDB_READ_TOKEN` are server-only: never import them into client code or give them a `NEXT_PUBLIC_` prefix.
- Vercel needs all four variables (Production and Preview).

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

Before opening a pull request, run `npx tsc --noEmit`, `npm run lint` and `npm test`.

## Project layout

```
app/              pages and API routes (App Router)
components/       shared UI (layout, movie cards and dialogs, form controls)
lib/              data access, auth and user state, hooks
lib/recommender/  scoring as pure functions, with every weight in constants.ts
supabase/         SQL migrations
scripts/          seeding, evaluation and checks (run with tsx)
types/            the data contract (movie.ts) and generated DB types
docs/             design spec, recommender write-up, this guide
```

`CLAUDE.md` holds the project rules (design tokens, accessibility requirements, hard rules such as "no play buttons" and 1–10 ratings) and the team task list.

## How we work

- `main` is always working code. Every change goes through a pull request; nobody pushes to it directly.
- Work on a branch: `git switch -c your-name/what-youre-doing`.
- Push it, open a pull request, run the checks above, then merge.
- Pull `main` before starting anything new: `git switch main && git pull`.

## Try the demo

Signed-out visitors see a **Try the demo** button on Home and on the sign-in page. It signs them into their own guest account (Supabase anonymous sign-in, anon key only) and fills it, through RLS, with the profile in `lib/demo-account.ts`: 18 ratings, a watched-but-unrated movie, a watchlist and stated preferences. Each visitor gets a separate account, so nobody overwrites anyone else's demo.

Guest accounts pile up over time. To clear ones older than a week, run this in the SQL editor (their rows go with them via `on delete cascade`):

```sql
delete from auth.users where is_anonymous and created_at < now() - interval '7 days';
```

## Search

All matching and ranking is one Postgres function, `search_catalog` (`supabase/migrations/0005_search.sql`, reading normalized columns precomputed by `0006_search_precompute.sql`), called through `supabase.rpc` by `lib/catalog.ts`.

- Titles, directors and cast are normalized (lowercase, accents and punctuation dropped), so "amelie" finds Amélie and "spider man" finds Spider-Man.
- A movie takes its best tier: exact title, title prefix, title word-start, title contains (3+ characters only), director word-start, cast word-start. Ties break on vote count.
- People searches return their movies with a "Directed by" / "Stars" hint.
- Only when nothing matches does a trigram-similarity fallback (threshold 0.3) offer close matches for typos.

`npm run check-search` runs the acceptance cases against the live catalog with the anon key.

## Import on search miss

If a search of 3+ characters finds nothing, or only typo guesses, `/api/search` asks TMDB (`lib/catalog-admin.ts`), saves up to 5 films with 20+ votes to `public.movies` permanently, and returns them in the same response.

- It has a 4 second budget and never fails the search.
- A query that imports nothing is remembered for 10 minutes, and identical concurrent requests share one TMDB call. Both caches are per serverless instance and best-effort.
- Responses where an import was attempted are `no-store` and carry `x-watchnow-imported: <n>`.
- This is the only app code that uses `SUPABASE_SERVICE_ROLE_KEY`.
