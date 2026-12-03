# Infinite Tsukuyomi

A story-driven capture the flag learning lab by ALWINJO / SILENT SHADOW.

## Play

Create an account, solve the evidence puzzles in each chapter, and submit flags in `TSUKUYOMI{...}` format. Completing a chapter unlocks the next chapter and restores a memory. Story hints are free. Arena hints deduct points; teammates share both hints and scored solves. Competition entries are fixed when you join. The leaderboard sorts by points, then the earliest final solve.

The curriculum contains 8 chapters, 16 story puzzles, and 3 practice arena puzzles covering encoding, classical cryptography, file signatures, fictional HTTP/DNS evidence, access control, and evidence correlation. These are beginner learning exercises, not isolated vulnerable service instances. Practice flags are deliberately present in the server-side seed source; this public repository is suitable for learning, not a secret competitive event. Add unpublished event-specific challenges through the admin console for an actual competition.

## Stack

React + TypeScript + Vite frontend on Cloudflare Pages; an advanced-mode Pages Worker proxies `/api/*` to an Express + Prisma API on Render; PostgreSQL stores accounts, team membership, hints, submissions, scores, and progression. Cookies remain on the Pages origin, avoiding third-party cookie dependence. Flag hashes and salts are never returned by challenge endpoints.

## Local development

Requires Node 22 and PostgreSQL 16 (or Docker).

```sh
npm --prefix apps/api ci
npm --prefix apps/web ci
# Copy apps/api/.env.example to apps/api/.env and edit the values.
docker compose up -d db
# docker-compose defaults: user tsukuyomi, password devpassword, database tsukuyomi
cd apps/api
npx prisma migrate deploy
npm run db:seed
npm run dev
# In a second terminal at the repository root:
npm run dev:web
```

Open http://localhost:5173. Set `DATABASE_URL` to your PostgreSQL connection string and `JWT_SECRET` to a random value of at least 32 characters. Keep secrets outside source control.

## Administrator setup

No default administrator or public bootstrap route exists. On a new deployment set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the Render environment, then redeploy to run the seed. Use a unique 12â€“72 byte password and an email not already registered in the app. The create-only seed never changes an existing user's role or password. Sign in at the Pages URL and open Admin to create drafts, publish/archive challenges, and schedule competitions. Remove `ADMIN_PASSWORD` from the Render environment after the account has been created. Existing records and operator edits are preserved by subsequent seeds.

## Deployment

`render.yaml` defines a free Node API and free PostgreSQL database in Singapore. The database is private to Render services. Render generates the session secret. Migrations and the idempotent curriculum seed run at startup before the server listens.

Cloudflare Pages configuration:

- Project: `infinite-tsukuyomi`; assigned URL: `https://infinite-tsukuyomi-2bl.pages.dev`
- Repository: this repository, branch `main`
- Build: `node scripts/build-pages.mjs`
- Output: `dist`
- Environment: `API_ORIGIN=https://infinite-tsukuyomi-api-d078.onrender.com`, `NODE_VERSION=22`
- API `CLIENT_ORIGIN`: `https://infinite-tsukuyomi-2bl.pages.dev`

Use the actual URL returned by Render if it includes a suffix. The Pages build copies the static frontend and proxy Worker into `dist`. Do not expose the database connection string or JWT secret in Pages or Vite environment variables.

**Free hosting limitations:** Render's free API sleeps after inactivity and can take about a minute to wake. Free Render PostgreSQL expires after 30 days. Upgrade the database or export/migrate its data before expiry; this configuration is a demo, not a permanent production service. Free instance hours and platform usage quotas still apply. See https://render.com/docs/free.

## Verification

```sh
npm run build
npm test
# With a disposable test database migrated and seeded, and DATABASE_URL/JWT_SECRET set:
node scripts/smoke-test.mjs
```

The integration smoke test starts its own API, creates uniquely named fixtures, verifies auth/CSRF, locked progression, duplicate scoring, inventory, team membership and invite races, competition boundaries, team hint penalties, and seed persistence, then removes only those fixtures. Never run it against production. CI uses PostgreSQL 16.

The core includes HTTP-only secure production cookies, strict origin checks on browser mutations, password hashing, request limits, role-checked admin routes, serialized scoring/progression transactions, atomic invite claims, and scoped hints. Public deployment does not imply an independent security audit or unlimited scale. Container-based practical labs, email verification/reset, and backups are future work.
