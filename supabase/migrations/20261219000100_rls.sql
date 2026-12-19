-- Row Level Security. Access control lives in the database, not the UI.
-- (select auth.uid()) is evaluated once per statement rather than per row.

alter table public.profiles enable row level security;
alter table public.activities enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.plans enable row level security;
alter table public.plan_sessions enable row level security;
alter table public.integrations enable row level security;

-- Anonymous visitors get nothing.
revoke all on public.profiles, public.activities, public.daily_summaries,
  public.plans, public.plan_sessions, public.integrations from anon;

-- profiles: read and edit own row. Rows are created by trigger; deletion happens via auth.users cascade.
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke insert, delete on public.profiles from authenticated;

-- activities: full CRUD on own rows. Users may only write manual entries.
create policy activities_select_own on public.activities for select to authenticated
  using (user_id = (select auth.uid()));
create policy activities_insert_own on public.activities for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'manual');
create policy activities_update_own on public.activities for update to authenticated
  using (user_id = (select auth.uid()) and source in ('manual','sample'))
  with check (user_id = (select auth.uid()) and source in ('manual','sample'));
create policy activities_delete_own on public.activities for delete to authenticated
  using (user_id = (select auth.uid()));

-- daily_summaries: read-only for users; written by trigger.
create policy daily_summaries_select_own on public.daily_summaries for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete on public.daily_summaries from authenticated;

-- plans / plan_sessions: read own; create and delete own (generation runs server-side as the user).
create policy plans_select_own on public.plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy plans_insert_own on public.plans for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy plans_update_own on public.plans for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy plans_delete_own on public.plans for delete to authenticated
  using (user_id = (select auth.uid()));

create policy plan_sessions_select_own on public.plan_sessions for select to authenticated
  using (user_id = (select auth.uid()));
create policy plan_sessions_insert_own on public.plan_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy plan_sessions_delete_own on public.plan_sessions for delete to authenticated
  using (user_id = (select auth.uid()));
revoke update on public.plan_sessions from authenticated;

-- integrations: browser roles may read status only. Credentials and all writes are server-side (service role).
revoke all on public.integrations from authenticated;
grant select (id, user_id, provider, status, scopes, consented_at, last_synced_at, created_at, updated_at)
  on public.integrations to authenticated;
create policy integrations_select_own on public.integrations for select to authenticated
  using (user_id = (select auth.uid()));
