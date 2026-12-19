// Local development seed: creates a demo user with sample activities.
// Usage: npm run seed   (reads .env.local)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
if (!/localhost|127\.0\.0\.1/.test(url) && process.env.ALLOW_REMOTE_SEED !== "1") {
  throw new Error("Refusing to seed a non-local database. Set ALLOW_REMOTE_SEED=1 to override.");
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const EMAIL = "demo@fitplan.test";
const PASSWORD = "demo-password-123"; // local development only

let userId;
const created = await admin.auth.admin.createUser({ email: EMAIL, password: PASSWORD, email_confirm: true });
if (created.error) {
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  userId = data?.users.find((u) => u.email === EMAIL)?.id;
  if (!userId) throw created.error;
} else {
  userId = created.data.user.id;
}

const { error: pErr } = await admin.from("profiles").update({
  display_name: "Demo",
  primary_goal: "improve_endurance",
  goal_details: "Run a half marathon in under 1:55 on April 12. I run 3 times a week and my longest run is 10 km.",
  unit_system: "metric",
  experience_level: "intermediate",
  training_days: [1, 3, 5, 6],
  equipment: ["dumbbells", "bike"],
  preferred_activities: ["run", "ride", "strength"],
  avoided_activities: ["swim"],
  limitations: null,
  timezone: "UTC",
  onboarded_at: new Date().toISOString(),
}).eq("id", userId);
if (pErr) throw pErr;

await admin.from("activities").delete().eq("user_id", userId).eq("source", "sample");

const day = (n, h = 7) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(h, 0, 0, 0);
  return d.toISOString();
};
const rows = [
  [1, "run", "Easy run", 35, 5.6, 142, 4],
  [2, "strength", "Full-body dumbbells", 40, null, null, 6],
  [4, "ride", "Tempo ride", 60, 24.5, 151, 7],
  [5, "run", "Intervals", 40, 7.1, 163, 8],
  [7, "walk", "Recovery walk", 30, 2.4, null, 2],
  [8, "run", "Long run", 70, 11.2, 148, 6],
  [10, "strength", "Upper body", 35, null, null, 5],
  [11, "ride", "Easy spin", 45, 16.0, 129, 3],
  [13, "run", "Steady run", 45, 7.4, 150, 5],
].map(([ago, activity_type, title, mins, km, hr, rpe]) => ({
  user_id: userId, source: "sample", activity_type, title,
  started_at: day(ago), duration_seconds: mins * 60,
  distance_meters: km == null ? null : km * 1000,
  avg_heart_rate: hr, perceived_effort: rpe,
}));
const { error: aErr } = await admin.from("activities").insert(rows);
if (aErr) throw aErr;

// A sample 3-day plan so the dashboard shows distance, specific workouts and pace/speed.
// All numbers are metric base units: meters, seconds, seconds per km.
await admin.from("plans").delete().eq("user_id", userId); // cascades to plan_sessions
const iso = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const { data: plan, error: planErr } = await admin.from("plans").insert({
  user_id: userId, start_date: iso(1), generator: "fallback",
  summary: "Sample plan: one quality run, one strength session, one steady ride.",
  disclaimer: "Sample data for local development. General fitness guidance only.",
}).select("id").single();
if (planErr) throw planErr;
const sessions = [
  {
    day_index: 0, session_date: iso(1), session_type: "workout", activity_type: "run", title: "Tempo run",
    duration_minutes: 47, intensity: "moderate", distance_meters: 8500, target_pace_sec_per_km: 335,
    description: "Easy start, a sustained comfortably hard block, then an easy finish.",
    rationale: "Builds the threshold pace you need for a sub-1:55 half marathon.",
    workout_steps: [
      { label: "Warm-up", reps: 1, distance_meters: 2000, pace_sec_per_km: 380, detail: "Easy, conversational" },
      { label: "Tempo", reps: 1, distance_meters: 5000, pace_sec_per_km: 300, detail: "Comfortably hard" },
      { label: "Cool-down", reps: 1, distance_meters: 1500, pace_sec_per_km: 390, detail: "Easy jog" },
    ],
  },
  {
    day_index: 1, session_date: iso(2), session_type: "workout", activity_type: "strength", title: "Full-body dumbbells",
    duration_minutes: 40, intensity: "moderate",
    description: "Leg and core strength to support running.",
    rationale: "Strength work lowers injury risk as weekly mileage rises.",
    workout_steps: [
      { label: "Goblet squat", reps: 3, detail: "10 reps, 60 s rest" },
      { label: "Dumbbell row", reps: 3, detail: "10 reps each side" },
      { label: "Romanian deadlift", reps: 3, detail: "10 reps, 60 s rest" },
      { label: "Plank", reps: 3, duration_seconds: 40, detail: "30 s rest" },
    ],
  },
  {
    day_index: 2, session_date: iso(3), session_type: "recovery", activity_type: "ride", title: "Steady endurance ride",
    duration_minutes: 59, intensity: "easy", distance_meters: 25000, target_pace_sec_per_km: 140.8,
    description: "Smooth aerobic riding to build base without adding impact.",
    rationale: "Adds aerobic volume while your legs recover from running.",
    workout_steps: [
      { label: "Spin-up", reps: 1, distance_meters: 5000, pace_sec_per_km: 150, detail: "Light gears, high cadence" },
      { label: "Steady", reps: 1, distance_meters: 20000, pace_sec_per_km: 138.5, detail: "Even effort" },
    ],
  },
].map((x) => ({ ...x, plan_id: plan.id, user_id: userId }));
const { error: sErr } = await admin.from("plan_sessions").insert(sessions);
if (sErr) throw sErr;

console.log(`Seeded ${rows.length} sample activities and a 3-day sample plan.\nSign in with ${EMAIL} / ${PASSWORD}`);
