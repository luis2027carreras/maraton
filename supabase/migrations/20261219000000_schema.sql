-- Core schema. Every user-owned table references auth.users with ON DELETE CASCADE,
-- so deleting the auth user removes all of that user's data.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  primary_goal text check (primary_goal in
    ('build_strength','improve_endurance','general_fitness','body_composition','event_prep','restart_habit')),
  experience_level text check (experience_level in ('beginner','intermediate','advanced')),
  training_days smallint[] not null default '{}'
    check (training_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  session_minutes smallint check (session_minutes between 10 and 180),
  equipment text[] not null default '{}',
  preferred_activities text[] not null default '{}',
  avoided_activities text[] not null default '{}',
  limitations text check (char_length(limitations) <= 500),
  timezone text not null default 'UTC',
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------- activities ----------
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null default 'manual' check (source in ('manual','sample','garmin')),
  external_id text,
  activity_type text not null check (activity_type in
    ('run','walk','ride','swim','strength','hiit','yoga','mobility','hike','row','other')),
  title text not null check (char_length(title) between 1 and 100),
  started_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds between 60 and 86400),
  distance_meters numeric(10,1) check (distance_meters >= 0),
  avg_heart_rate smallint check (avg_heart_rate between 30 and 230),
  perceived_effort smallint check (perceived_effort between 1 and 10),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activities_user_started_idx on public.activities (user_id, started_at desc);
-- Duplicate protection: same user, type and start instant is one activity.
create unique index activities_no_duplicates_idx on public.activities (user_id, activity_type, started_at);
-- Provider re-syncs must not create copies.
create unique index activities_external_idx on public.activities (user_id, source, external_id)
  where external_id is not null;
create trigger activities_updated_at before update on public.activities
  for each row execute function public.set_updated_at();

-- ---------- daily_summaries (derived; maintained by trigger) ----------
create table public.daily_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  summary_date date not null,
  activity_count integer not null default 0,
  total_duration_seconds integer not null default 0,
  total_distance_meters numeric(12,1),
  -- Session-RPE load (minutes x effort) over activities that have an effort rating. Null if none do.
  load_estimate numeric(8,1),
  is_estimated boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, summary_date)
);
create trigger daily_summaries_updated_at before update on public.daily_summaries
  for each row execute function public.set_updated_at();

-- ---------- plans ----------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  start_date date not null,
  status text not null default 'active' check (status in ('active','superseded')),
  generator text not null check (generator in ('ai','fallback')),
  model text,
  summary text,
  disclaimer text,
  -- Exactly what the generator was given (goal/preferences snapshot + activity summaries).
  inputs jsonb not null default '{}'::jsonb,
  data_notes text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index plans_user_created_idx on public.plans (user_id, created_at desc);

-- ---------- plan_sessions ----------
create table public.plan_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  user_id uuid not null,
  day_index smallint not null check (day_index between 0 and 2),
  session_date date not null,
  session_type text not null check (session_type in ('workout','recovery','rest')),
  activity_type text check (activity_type in
    ('run','walk','ride','swim','strength','hiit','yoga','mobility','hike','row','other')),
  title text not null check (char_length(title) <= 120),
  duration_minutes smallint check (duration_minutes between 0 and 180),
  intensity text check (intensity in ('easy','moderate','hard')),
  description text not null default '',
  rationale text not null default '',
  data_notes text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (plan_id, day_index),
  -- A session can only point at a plan owned by the same user.
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  foreign key (user_id) references auth.users (id) on delete cascade
);
create index plan_sessions_user_date_idx on public.plan_sessions (user_id, session_date);

-- ---------- integrations (schema only; disconnected by default) ----------
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('garmin')),
  status text not null default 'disconnected'
    check (status in ('disconnected','pending','connected','error')),
  scopes text[] not null default '{}',
  consented_at timestamptz,
  last_synced_at timestamptz,
  external_user_id text,
  -- Encrypted by the server before storage. Not readable by browser roles (see RLS migration).
  encrypted_credentials bytea,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);
create trigger integrations_updated_at before update on public.integrations
  for each row execute function public.set_updated_at();

-- ---------- new user bootstrap ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.integrations (user_id, provider) values (new.id, 'garmin') on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- daily summary maintenance ----------
create or replace function public.recompute_daily_summary(p_user uuid, p_ts timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare
  tz text;
  d date;
begin
  select coalesce(timezone, 'UTC') into tz from public.profiles where id = p_user;
  tz := coalesce(tz, 'UTC');
  d := (p_ts at time zone tz)::date;

  delete from public.daily_summaries where user_id = p_user and summary_date = d;

  insert into public.daily_summaries
    (user_id, summary_date, activity_count, total_duration_seconds, total_distance_meters, load_estimate)
  select p_user, d, count(*), sum(duration_seconds), sum(distance_meters),
         sum((duration_seconds / 60.0) * perceived_effort) filter (where perceived_effort is not null)
  from public.activities
  where user_id = p_user and (started_at at time zone tz)::date = d
  having count(*) > 0;
end $$;

create or replace function public.tg_activities_summary()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    perform public.recompute_daily_summary(old.user_id, old.started_at);
  end if;
  if tg_op in ('INSERT','UPDATE') then
    perform public.recompute_daily_summary(new.user_id, new.started_at);
  end if;
  return null;
end $$;

create trigger activities_refresh_summary after insert or update or delete on public.activities
  for each row execute function public.tg_activities_summary();

revoke all on function public.recompute_daily_summary(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.tg_activities_summary() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
