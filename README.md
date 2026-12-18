# WatchNow

**Rate the movies you've seen, and WatchNow tells you what to watch next and where to stream it.**

### [▶ Open the live app](https://watch-now-blush.vercel.app/)

No sign-up needed: click **Try the demo** for a guest account that already has ratings and preferences, so you see real recommendations right away.

Built by a three-person team, starting as a CSC 371 project at Wake Forest University.

---

## What it does

- **For You**: a personal list of recommendations, each with a reason (for example, "Because you loved Inception: heist, dreams"), plus stats on your taste, your watchlist and a rewatch list.
- **Recommend**: answer a few questions about tonight (mood, length, how intense, how adventurous) and get one pick plus alternatives.
- **Rate**: quick 1–10 ratings. You can mark a movie as watched without rating it, or add it to your watchlist.
- **Search**: find movies by title, director or actor, even with typos ("amelie" finds Amélie), or browse by genre. A movie that isn't in the catalog yet is fetched and added on the spot.
- **Where to watch**: every movie links out to the streaming services that have it.
- **Preferences**: tell it the genres, directors, actors and kinds of movies you like or want to skip.

WatchNow doesn't play movies. It helps you decide, then sends you to where the movie is.

## How the recommendations work

The recommender is **content-based**: it looks at what the movies you rated highly have in common (genres, keywords, director, cast) and scores about 22,000 movies by how much they share with them. It also weighs the preferences you state, each movie's quality, and how mainstream or niche your taste runs.

- **No AI model and no other users' data.** Every recommendation comes from your own ratings, and the same inputs always give the same results.
- **Explainable.** Each pick comes with the reason it was chosen.
- **Tested.** The scoring is written as small, pure functions with unit tests, and an offline evaluation runs test personas against the real catalog to catch regressions.

The full write-up, with the formulas, is in [docs/RECOMMENDER.md](docs/RECOMMENDER.md).

## Built with

| | |
|---|---|
| **App** | Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4 |
| **Data and accounts** | Supabase (Postgres and Auth), with row-level security on every user table |
| **Movie data** | TMDB API for movie details, posters and where-to-watch |
| **Testing** | Vitest |
| **Hosting** | Vercel |

A few things worth a look in the code:

- [`lib/recommender/`](lib/recommender/): the recommendation engine, with every weight and threshold named in one constants file.
- [`supabase/migrations/0005_search.sql`](supabase/migrations/0005_search.sql): search ranking and typo tolerance done in a single Postgres function.
- **Security:** users can only ever read and change their own data, enforced by the database rather than the app. Secret keys never reach the browser.
- **Accessibility:** WCAG AA contrast, full keyboard navigation, reduced-motion support and text alternatives for every chart.

## Team

- [gabepmalik27-ai](https://github.com/gabepmalik27-ai)
- [matthewj29-hills](https://github.com/matthewj29-hills)
- [gdangles](https://github.com/gdangles)

## Running it yourself

You'll need Node 20+, a Supabase project and a TMDB API token.

```bash
git clone https://github.com/gabepmalik27-ai/watchNow.git
cd watchNow
npm install
cp .env.example .env.local   # then fill in the four values
npm run dev                  # http://localhost:3000
```

Database setup, required Supabase settings, scripts and how the team works are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability data comes from JustWatch via TMDB.
