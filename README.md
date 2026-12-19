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
- `…_goal_units_workouts.sql`: your concrete goal text and units preference on `profiles` (and removal of the session-length preference), plus the specific-workout, distance and pace columns on `plan_sessions` with a constraint that every non-rest session carries them.
- `…_rls.sql`: RLS on every table. Users can only touch their own rows; `daily_summaries` is read-only to users; `integrations` exposes status columns only (credentials are not selectable by browser roles and all writes are server-side).

Design notes: deleting an `auth.users` row cascades to all user data. `plan_sessions` uses a composite foreign key `(plan_id, user_id)` so a session can't be attached to someone else's plan. Duplicate activities (same user, type and start time) are rejected by a unique index. Daily summaries use the profile's timezone at write time; if a user changes timezone, older summaries aren't recomputed.

## Units, goal and workouts

- **Units toggle** (top bar): km ↔ mi. It switches distance, pace (min/km ↔ min/mi) and rides' speed (km/h ↔ mph), saved on your profile. Swims show m ↔ yd and rowing always shows meters and /500 m, matching how those sports are measured. Everything is **stored metric** (meters, seconds, seconds per km) and converted for display, so toggling never changes your data. The activity form reads distance in the unit it showed you.
- **Your specific goal** (Settings / onboarding): free text, up to 1000 characters, in addition to the goal category. `buildPlannerInput` in `src/lib/plan.ts` is the payload for the plan generator and includes it verbatim; there is no session-length input, so the generator picks session lengths from the goal.
- **Every planned workout** must carry a total time and the specific workout as ordered steps. Run, walk, ride, swim, hike and row sessions must also carry total distance and target pace/speed, and each step needs its own. This is enforced twice: `planSessionSchema` validates generator output in the app, and a database check constraint rejects incomplete rows. Strength, yoga and similar sessions have steps (exercise, sets, detail) but no distance. `PLAN_OUTPUT_RULES` is the matching text for the generator prompt.
- Because the toggle converts the structured numbers, the generator must keep distances and paces out of titles, descriptions and step details. Those are free text and don't convert.

## Tests

```bash
npm test                      # unit tests (validation, time helpers, units, plan contract)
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
