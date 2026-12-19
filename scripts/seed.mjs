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
  experience_level: "intermediate",
  training_days: [1, 3, 5, 6],
  session_minutes: 45,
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

console.log(`Seeded ${rows.length} sample activities.\nSign in with ${EMAIL} / ${PASSWORD}`);
