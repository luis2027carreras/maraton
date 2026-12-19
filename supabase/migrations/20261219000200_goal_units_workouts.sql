-- 1) Profiles: concrete goal text, unit preference; session length is gone (it varies with the goal).
alter table public.profiles drop column if exists session_minutes;

alter table public.profiles
  add column goal_details text check (char_length(goal_details) <= 1000),
  add column unit_system text not null default 'metric' check (unit_system in ('metric','imperial'));

-- 2) Plan sessions: the specific workout, total distance and target pace.
-- Everything is stored in metric base units; the app converts for display.
--   distance_meters          total planned distance
--   target_pace_sec_per_km   average target pace (rides are shown as speed, swims per 100 m, etc.)
--   workout_steps            ordered steps, validated in the app by planStepSchema (src/lib/plan.ts):
--                            [{label, reps, distance_meters?, duration_seconds?, pace_sec_per_km?, detail?}]
alter table public.plan_sessions
  add column distance_meters numeric(10,1) check (distance_meters > 0),
  add column target_pace_sec_per_km numeric(7,1) check (target_pace_sec_per_km > 0),
  add column workout_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(workout_steps) = 'array');

-- Session length is no longer capped by a preference, so a long run or ride must fit: allow up to 8 hours.
alter table public.plan_sessions drop constraint if exists plan_sessions_duration_minutes_check;
alter table public.plan_sessions
  add constraint plan_sessions_duration_minutes_check check (duration_minutes between 0 and 480);

-- Every non-rest session must carry its specific workout and total time, and distance sports
-- must also carry total distance and target pace. NOT VALID: enforced for new rows, and any
-- rows written before this migration are left alone instead of blocking it.
alter table public.plan_sessions
  add constraint plan_sessions_workout_complete check (
    session_type = 'rest'
    or (
      activity_type is not null
      and coalesce(duration_minutes, 0) >= 1
      and jsonb_array_length(workout_steps) >= 1
      and (
        activity_type not in ('run','walk','ride','swim','hike','row')
        or (distance_meters is not null and target_pace_sec_per_km is not null)
      )
    )
  ) not valid;
