// Database-level access-control tests. They need a running Supabase (local: `supabase start`)
// with migrations applied, and are skipped unless these variables are set:
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const enabled = Boolean(url && anon && service);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const stamp = Date.now();
const password = "rls-test-password-123";

describe.skipIf(!enabled)("row level security", () => {
  let admin: SupabaseClient, a: SupabaseClient, b: SupabaseClient;
  let aId = "", bId = "", planA = "", activityA = "";

  async function signedIn(email: string) {
    const c = createClient(url!, anon!, opts);
    const { error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return c;
  }

  beforeAll(async () => {
    admin = createClient(url!, service!, opts);
    const mk = async (tag: string) => {
      const email = `rls-${tag}-${stamp}@fitplan.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      return { id: data.user.id, email };
    };
    const [ua, ub] = [await mk("a"), await mk("b")];
    aId = ua.id; bId = ub.id;
    a = await signedIn(ua.email); b = await signedIn(ub.email);

    const act = await a.from("activities").insert({
      user_id: aId, activity_type: "run", title: "A run", started_at: "2026-12-18T07:00:00Z", duration_seconds: 1800, perceived_effort: 5,
    }).select("id").single();
    if (act.error) throw act.error;
    activityA = act.data.id;
    const plan = await a.from("plans").insert({ user_id: aId, start_date: "2026-12-20", generator: "fallback" }).select("id").single();
    if (plan.error) throw plan.error;
    planA = plan.data.id;
  });

  afterAll(async () => {
    if (!enabled) return;
    await admin.auth.admin.deleteUser(aId);
    await admin.auth.admin.deleteUser(bId);
  });

  it("creates a profile and a disconnected Garmin integration for new users", async () => {
    const p = await a.from("profiles").select("id").eq("id", aId);
    expect(p.data).toHaveLength(1);
    const i = await a.from("integrations").select("status").eq("provider", "garmin").single();
    expect(i.data?.status).toBe("disconnected");
  });

  it("hides one user's rows from another", async () => {
    expect((await b.from("activities").select("id")).data).toEqual([]);
    expect((await b.from("plans").select("id")).data).toEqual([]);
    expect((await b.from("profiles").select("id").eq("id", aId)).data).toEqual([]);
  });

  it("blocks cross-user updates and deletes (zero rows affected)", async () => {
    const upd = await b.from("activities").update({ title: "hijacked" }).eq("id", activityA).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await b.from("activities").delete().eq("id", activityA).select();
    expect(del.data ?? []).toHaveLength(0);
    const still = await a.from("activities").select("title").eq("id", activityA).single();
    expect(still.data?.title).toBe("A run");
  });

  it("rejects inserting rows on behalf of another user", async () => {
    const r = await b.from("activities").insert({
      user_id: aId, activity_type: "run", title: "x", started_at: "2026-12-17T07:00:00Z", duration_seconds: 600,
    });
    expect(r.error).not.toBeNull();
  });

  it("rejects plan sessions that point at another user's plan", async () => {
    const r = await b.from("plan_sessions").insert({
      plan_id: planA, user_id: bId, day_index: 0, session_date: "2026-12-20", session_type: "rest", title: "Rest",
    });
    expect(r.error).not.toBeNull();
  });

  it("requires the specific workout, distance and pace on distance sessions", async () => {
    const base = { plan_id: planA, user_id: aId, session_date: "2026-12-20", session_type: "workout", activity_type: "run", title: "Tempo run", duration_minutes: 47 };
    const steps = [{ label: "Tempo", reps: 1, distance_meters: 5000, pace_sec_per_km: 300 }];
    const incomplete = await a.from("plan_sessions").insert({ ...base, day_index: 1, workout_steps: steps });
    expect(incomplete.error?.code).toBe("23514"); // check_violation: no distance or pace
    const noSteps = await a.from("plan_sessions").insert({ ...base, day_index: 1, distance_meters: 5000, target_pace_sec_per_km: 300 });
    expect(noSteps.error?.code).toBe("23514");
    const complete = await a.from("plan_sessions").insert({ ...base, day_index: 0, distance_meters: 5000, target_pace_sec_per_km: 300, workout_steps: steps });
    expect(complete.error).toBeNull();
  });

  it("does not let users write derived summaries", async () => {
    const r = await a.from("daily_summaries").insert({ user_id: aId, summary_date: "2026-12-01" });
    expect(r.error).not.toBeNull();
  });

  it("keeps integration credentials unreadable and integration writes server-only", async () => {
    expect((await a.from("integrations").select("encrypted_credentials")).error).not.toBeNull();
    const upd = await a.from("integrations").update({ status: "connected" }).eq("provider", "garmin");
    expect(upd.error).not.toBeNull();
  });

  it("rejects duplicate activities", async () => {
    const r = await a.from("activities").insert({
      user_id: aId, activity_type: "run", title: "dup", started_at: "2026-12-18T07:00:00Z", duration_seconds: 1800,
    });
    expect(r.error?.code).toBe("23505");
  });

  it("maintains daily summaries as activities change", async () => {
    let s = await a.from("daily_summaries").select("*").eq("summary_date", "2026-12-18").single();
    expect(s.data?.activity_count).toBe(1);
    expect(s.data?.total_duration_seconds).toBe(1800);
    expect(Number(s.data?.load_estimate)).toBe(150); // 30 min x effort 5
    await a.from("activities").delete().eq("id", activityA);
    const gone = await a.from("daily_summaries").select("id").eq("summary_date", "2026-12-18");
    expect(gone.data).toEqual([]);
  });
});
