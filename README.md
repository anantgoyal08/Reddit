## Devvit React Starter

A starter to build web applications on Reddit's developer platform

- [Devvit](https://developers.reddit.com/): A way to build and deploy immersive games on Reddit
- [Vite](https://vite.dev/): For compiling the webView
- [React](https://react.dev/): For UI
- [Hono](https://hono.dev/): For backend logic
- [Tailwind](https://tailwindcss.com/): For styles
- [TypeScript](https://www.typescriptlang.org/): For type safety

## Getting Started

> Make sure you have Node 22 downloaded on your machine before running!

1. Run `npm create devvit@latest --template=react`
2. Go through the installation wizard. You will need to create a Reddit account and connect it to Reddit developers
3. Copy the command on the success page into your terminal

## Commands

- `npm run dev`: Starts a development server where you can develop your application live on Reddit.
- `npm run build`: Builds your client and server projects
- `npm run deploy`: Uploads a new version of your app
- `npm run launch`: Publishes your app for review
- `npm run login`: Logs your CLI into Reddit
- `npm run type-check`: Type checks, lints, and prettifies your app

## Karma Clash daily challenge

The React post views request `GET /api/challenge` from the Hono server. The server
returns the same five manually curated questions to everyone for that UTC day.
Three curated sets rotate by UTC date. The response includes the voting window,
but does not expose a correct answer or vote totals.

The question data and selection logic are in `src/server/core/challenge.ts`;
the route is in `src/server/routes/api.ts`; and the shared response shape is in
`src/shared/api.ts`. Run `npm run test:unit` to check the UTC selection and
response rules.

The same API router exposes `GET /api/player`. It asks Devvit's server-side
Reddit client for the current user; it never accepts a username from the browser.
The Reddit API permission is declared in `devvit.json`. Custom posts use the
configured `default` entry point, whose welcome screen opens the `game` entry
point after a user click.

Community ballots use `GET /api/votes` to reload a player's saved choices and
`POST /api/votes` to submit one choice for a question. The server takes the
player ID from Devvit request context, validates the question and voting window,
and uses a Redis transaction so the ballot and aggregate count update together.
Ballots are stored per player for 30 days after the voting window; small
community totals are retained for results. `GET /api/votes/results?date=YYYY-MM-DD`
does not return totals until that day's UTC voting window has ended. Devvit Redis
is isolated to each installed subreddit, so these tallies represent that
subreddit and are not cross-subreddit totals.

Predictions use `GET /api/predictions` to reload a player's saved choices and
`POST /api/predictions` to lock one prediction per question before the UTC
voting window closes. The server verifies the Reddit user and challenge date.
After voting closes, `POST /api/predictions/score` requires all five saved
predictions, calculates points from recorded community totals, and stores the
result once. Correct answers earn 100 points; all five correct answers earn an
additional 200. A tied question or one with no recorded votes has no winner and
earns no points. Scores are calculated by the backend, not supplied by the
browser.

Completed scores update a per-player profile and daily, Monday-starting weekly,
and overall Redis sorted-set leaderboards in the same transaction. UTC challenge
dates determine streaks. Accuracy counts predictions only for questions with a
decisive community result. Profile and leaderboard data are scoped to the
subreddit installation because Devvit Redis is not shared across communities.
The profile request also settles a complete score from the previous UTC day if
the player returns after voting closes; this avoids requiring a separate
long-running server or scheduler.

The results screen creates a shareable text summary and copies it to the
clipboard when the embedded browser permits it; the text remains selectable
for manual copying. It does not post a Reddit comment on the player's behalf.

Cross-subreddit community battle standings are intentionally unavailable.
Devvit Redis data is namespaced per installation, and the official Redis
guidance recommends a shared HTTP service for cross-community data. This
project has no such service configured, so it displays the local subreddit
leaderboard as the supported alternative instead of fabricating a global
ranking. See the [Devvit Redis documentation](https://developers.reddit.com/docs/capabilities/server/redis).
