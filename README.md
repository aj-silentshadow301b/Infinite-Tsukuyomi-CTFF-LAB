# Infinite Tsukuyomi

A story-driven capture the flag learning lab by ALWINJO / SILENT SHADOW.

## Play

Create an account, solve the evidence puzzles in each chapter, and submit flags in `TSUKUYOMI{...}` format. Completing a chapter unlocks the next chapter and restores a memory. Story hints are free. Arena hints deduct points; teammates share both hints and scored solves. Competition entries are fixed when you join. The leaderboard sorts by points, then the earliest final solve.

The curriculum contains 8 chapters, 16 story puzzles, and 3 practice arena puzzles covering encoding, classical cryptography, file signatures, fictional HTTP/DNS evidence, access control, and evidence correlation. These are beginner learning exercises, not isolated vulnerable service instances. Practice flags are deliberately present in the server-side seed source; this public repository is suitable for learning, not a secret competitive event. Add unpublished event-specific challenges through the admin console for an actual competition.

## Stack

The React and TypeScript frontend and production API run on Cloudflare Pages. D1 stores player records, challenges, and competition scores. A private SQLite-backed Durable Object runs bcrypt for registration and sign-in, including passwords migrated from PostgreSQL. Sessions use secure HTTP-only cookies. The Express and PostgreSQL implementation is available for local development.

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

Register and sign in with the account you want to use. In the private Cloudflare D1 console, verify its ID and email, then assign the role using that exact ID. Sign in at the site and open Admin to manage challenges and competitions.

```sql
SELECT id, email, username FROM User WHERE email = 'your-verified-email@example.com';
UPDATE User SET role = 'ADMIN' WHERE id = 'verified-account-id';
```

## Production deployment

[Play Infinite Tsukuyomi](https://infinite-tsukuyomi-2bl.pages.dev). The Cloudflare Pages project builds `main` with `node scripts/build-pages.mjs` and publishes `dist`. Its production bindings are `DB` (D1 database `infinite-tsukuyomi-lab`) and `PASSWORDS` (the `Passwords` Durable Object in the private `infinite-tsukuyomi-passwords` Worker). The Pages build uses Node 22. Preview deployments need separate test bindings for interactive play.

The D1 schema is in `cloudflare/schema.sql`. The password Worker source is `cloudflare/passwords.mjs`; bundle it using esbuild with the locked bcryptjs dependency from `apps/api`. Deploy it with a SQLite class migration for `Passwords` when creating a new namespace. The published application runs on request within [Cloudflare free-tier quotas](https://developers.cloudflare.com/pages/functions/pricing/).

## Verification

```sh
npm run build
npm test
node scripts/test-cloudflare.mjs
# With a disposable test database migrated and seeded, and DATABASE_URL/JWT_SECRET set:
node scripts/smoke-test.mjs
```

The integration smoke test starts its own API, creates uniquely named fixtures, verifies auth/CSRF, locked progression, duplicate scoring, inventory, team membership and invite races, competition boundaries, team hint penalties, and seed persistence, then removes only those fixtures. Never run it against production. CI uses PostgreSQL 16.

The core includes HTTP-only secure production cookies, strict origin checks on browser mutations, password hashing, request limits, role-checked admin routes, serialized scoring/progression transactions, atomic invite claims, and scoped hints. Public deployment does not imply an independent security audit or unlimited scale. Container-based practical labs, email verification/reset, and backups are future work.
