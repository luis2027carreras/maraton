# FitPlan

Personalized 3-day workout plans. Next.js (App Router, TypeScript) + Supabase Auth, Postgres and Row Level Security.

> **Status:** step 1 of 3 is built: project, database, auth, onboarding, manual activities, dashboard shell, settings.
> Still to build: plan generation (step 2), plan/RLS/edge-case tests for planning and final docs (step 3). The Garmin integration is schema-only by design.

## Local setup

Prerequisites: Node 20.6+, Docker, the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase init            # once; creates supabase/config.toml (keeps existing migrations)
supabase start           # prints the local API URL, anon key and service_role key
cp .env.example .env.local   # paste those values in
supabase db reset        # applies supabase/migrations
npm run seed             # optional: demo@fitplan.test / demo-password-123 with sample activities (local only)
npm run dev              # http://localhost:3000
```

Local auth emails (confirmation, reset) are caught by Inbucket at http://localhost:54324.

## Environment variables

| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Supabase API. Safe to expose; RLS protects data. |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Account deletion and seeding. Bypasses RLS. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SITE_URL` | server | Base URL for email links. Must be in Supabase Auth's redirect allow-list. |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | server only | Plan generation (step 2). |
| `GARMIN_*`, `INTEGRATION_ENCRYPTION_KEY` | server only | Reserved for the Garmin integration. Unused. |

## Database

Migrations live in `supabase/migrations`:

- `…_schema.sql`: tables, constraints, indexes, `updated_at` triggers, new-user bootstrap (profile + disconnected Garmin row), and the trigger that keeps `daily_summaries` in sync with `activities`.
- `…_rls.sql`: RLS on every table. Users can only touch their own rows; `daily_summaries` is read-only to users; `integrations` exposes status columns only (credentials are not selectable by browser roles and all writes are server-side).

Design notes: deleting an `auth.users` row cascades to all user data. `plan_sessions` uses a composite foreign key `(plan_id, user_id)` so a session can't be attached to someone else's plan. Duplicate activities (same user, type and start time) are rejected by a unique index. Daily summaries use the profile's timezone at write time; if a user changes timezone, older summaries aren't recomputed.

## Tests

```bash
npm test                      # unit tests (validation, time helpers)
```
`tests/rls.integration.test.ts` runs automatically when the three Supabase variables are set (point them at a **local** instance) and is skipped otherwise.

## Security notes

- Every server action re-validates input with Zod and re-checks the session with `auth.getUser()`.
- Auth errors are deliberately generic (no account enumeration); server logs record error codes only, never emails, tokens or request bodies.
- Security headers are set in `next.config.mjs`. Add a Content-Security-Policy before production.

## Deployment (Vercel + Supabase)

1. Create a Supabase project; run `supabase link` then `supabase db push`.
2. In Supabase Auth settings, set Site URL to your production URL and add `https://<domain>/auth/callback` to the redirect allow-list.
3. Import the repo in Vercel and set the environment variables above (service role key as a server-only secret).
4. Never run `npm run seed` against production.
