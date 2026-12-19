import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "./crypto";
import { summarizeGarmin, type GarminRecovery, type GarminSummary } from "./plan";

/**
 * Garmin Connect Personal API (read-only, one key per Garmin account).
 * Each FitPlan user pastes their OWN key; it is stored encrypted and only ever used server-side.
 * Garmin's terms limit the Personal API to personal, non-commercial use of your own data.
 */
const BASE = "https://personal.connectapi.garmin.com";
const TOKEN_URL = `${BASE}/personalapitoken-service/personal-api/personal-api-key/token`;

export class GarminError extends Error {
  constructor(message: string, public kind: "auth" | "rate_limit" | "network" | "unexpected") {
    super(message);
  }
}

/** Exchanges the personal API key for a 24 hour access token (no refresh tokens exist: just ask again). */
export async function getAccessToken(apiKey: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Authorization: `ApiKey ${apiKey}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new GarminError("We couldn't reach Garmin. Try again in a minute.", "network");
  }
  if (res.status === 401 || res.status === 403) {
    throw new GarminError("Garmin rejected that key. It may be mistyped, expired or deleted.", "auth");
  }
  if (res.status === 429) throw new GarminError("Garmin is rate limiting requests. Try again shortly.", "rate_limit");
  if (!res.ok) throw new GarminError(`Garmin returned an unexpected response (${res.status}).`, "unexpected");

  const text = (await res.text()).trim();
  // The token comes back as plain text; tolerate a JSON body too.
  if (text.startsWith("{")) {
    try {
      const j = JSON.parse(text) as { access_token?: string; token?: string };
      const t = j.access_token ?? j.token;
      if (typeof t === "string" && t) return t;
    } catch { /* fall through */ }
    throw new GarminError("Garmin returned a token we couldn't read.", "unexpected");
  }
  if (!text) throw new GarminError("Garmin returned an empty token.", "unexpected");
  return text;
}

async function garminGet(token: string, path: string, params: Record<string, string | number> = {}): Promise<unknown> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new GarminError("We couldn't reach Garmin. Try again in a minute.", "network");
  }
  if (res.status === 401 || res.status === 403) throw new GarminError("Garmin rejected the request. Reconnect your key.", "auth");
  if (res.status === 429) throw new GarminError("Garmin is rate limiting requests. Try again shortly.", "rate_limit");
  if (!res.ok) throw new GarminError(`Garmin returned an unexpected response (${res.status}).`, "unexpected");
  return res.json();
}

// ---------- activities ----------

// Field names follow Garmin Connect's activity list. Everything is optional and unknown fields are ignored,
// so a renamed field drops that value instead of breaking the sync.
const rawActivity = z.object({
  activityId: z.union([z.number(), z.string()]),
  activityName: z.string().nullish(),
  startTimeGMT: z.string().nullish(),
  activityType: z.object({ typeKey: z.string().nullish() }).passthrough().nullish(),
  distance: z.number().nullish(), // meters
  duration: z.number().nullish(), // seconds
  averageHR: z.number().nullish(),
}).passthrough();
export type RawGarminActivity = z.infer<typeof rawActivity>;

const TYPE_MAP: Record<string, string> = {
  running: "run", trail_running: "run", treadmill_running: "run", track_running: "run", virtual_run: "run",
  walking: "walk", casual_walking: "walk", speed_walking: "walk",
  cycling: "ride", road_biking: "ride", mountain_biking: "ride", gravel_cycling: "ride",
  indoor_cycling: "ride", virtual_ride: "ride", e_bike_fitness: "ride",
  lap_swimming: "swim", open_water_swimming: "swim", swimming: "swim",
  strength_training: "strength", hiit: "hiit", yoga: "yoga", pilates: "yoga",
  hiking: "hike", rowing: "row", indoor_rowing: "row",
};
const TYPE_TITLE: Record<string, string> = {
  run: "Run", walk: "Walk", ride: "Ride", swim: "Swim", strength: "Strength", hiit: "Interval training",
  yoga: "Yoga", mobility: "Mobility", hike: "Hike", row: "Row", other: "Workout",
};

export function mapActivityType(typeKey: string | null | undefined): string {
  return TYPE_MAP[(typeKey ?? "").toLowerCase()] ?? "other";
}

function parseGmt(s: string | null | undefined): Date | null {
  if (!s) return null;
  const iso = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s.replace(" ", "T")}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** One Garmin activity -> one `activities` row, or null if it can't satisfy the table's constraints. */
export function mapGarminActivity(raw: RawGarminActivity, userId: string) {
  const started = parseGmt(raw.startTimeGMT);
  const duration = Math.round(raw.duration ?? 0);
  if (!started || duration < 60 || duration > 86_400) return null;
  const type = mapActivityType(raw.activityType?.typeKey);
  const distance = raw.distance != null && raw.distance > 0 && raw.distance < 1e7 ? Math.round(raw.distance * 10) / 10 : null;
  const hr = raw.averageHR != null ? Math.round(raw.averageHR) : null;
  return {
    user_id: userId,
    source: "garmin" as const,
    external_id: String(raw.activityId),
    activity_type: type,
    title: (raw.activityName?.trim() || TYPE_TITLE[type]).slice(0, 100),
    started_at: started.toISOString(),
    duration_seconds: duration,
    distance_meters: distance,
    avg_heart_rate: hr != null && hr >= 30 && hr <= 230 ? hr : null,
  };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export async function fetchActivities(token: string, days: number): Promise<{ items: RawGarminActivity[]; skipped: number }> {
  const end = new Date();
  const start = new Date(end.getTime() - days * 86_400_000);
  const items: RawGarminActivity[] = [];
  let skipped = 0;
  const PAGE = 50;
  for (let page = 0; page < 4; page++) {
    const json = await garminGet(token, "/activitylist-service/activities/search/activities", {
      start: page * PAGE, limit: PAGE, startDate: ymd(start), endDate: ymd(end),
    });
    const list: unknown[] = Array.isArray(json)
      ? json
      : ((json as { activities?: unknown[]; activityList?: unknown[] } | null)?.activities
        ?? (json as { activityList?: unknown[] } | null)?.activityList ?? []);
    for (const entry of list) {
      const r = rawActivity.safeParse(entry);
      if (r.success) items.push(r.data); else skipped++;
    }
    if (list.length < PAGE) break;
  }
  return { items, skipped };
}

// ---------- recovery signals (best effort) ----------

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Resting heart rate and HRV, read defensively. These payload shapes are less certain than activities,
 * so any failure just means the AI gets no recovery data. It never blocks a sync or a plan.
 */
export async function fetchRecovery(token: string): Promise<GarminRecovery> {
  const today = ymd(new Date());
  const out: NonNullable<GarminRecovery> = {};
  try {
    const hr = (await garminGet(token, "/wellness-service/wellness/dailyHeartRate", { date: today })) as Record<string, unknown> | null;
    out.resting_hr = num(hr?.restingHeartRate);
    out.resting_hr_7d_avg = num(hr?.lastSevenDaysAvgRestingHeartRate);
  } catch (e) { if (e instanceof GarminError && e.kind === "auth") throw e; }
  try {
    const hrv = (await garminGet(token, `/hrv-service/hrv/${today}`)) as { hrvSummary?: Record<string, unknown> } | null;
    out.hrv_weekly_avg_ms = num(hrv?.hrvSummary?.weeklyAvg);
    out.hrv_last_night_ms = num(hrv?.hrvSummary?.lastNightAvg);
    const status = hrv?.hrvSummary?.status;
    if (typeof status === "string") out.hrv_status = status.toLowerCase();
  } catch (e) { if (e instanceof GarminError && e.kind === "auth") throw e; }
  return Object.values(out).some((v) => v !== undefined) ? out : null;
}

// ---------- per-user sync (service role: users can't write source = 'garmin' themselves) ----------

async function loadApiKey(admin: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await admin.from("integrations").select("status, encrypted_credentials")
    .eq("user_id", userId).eq("provider", "garmin").maybeSingle();
  if (error || !data || data.status === "disconnected" || !data.encrypted_credentials) {
    throw new GarminError("Garmin isn't connected.", "auth");
  }
  return decryptSecret(data.encrypted_credentials as string);
}

async function markError(admin: SupabaseClient, userId: string) {
  await admin.from("integrations").update({ status: "error" }).eq("user_id", userId).eq("provider", "garmin");
}

/** Pulls recent Garmin activities into `activities`. Returns how many were new. */
export async function syncGarminForUser(admin: SupabaseClient, userId: string, days = 28): Promise<{ added: number; skipped: number }> {
  const apiKey = await loadApiKey(admin, userId);
  let token: string;
  try {
    token = await getAccessToken(apiKey);
  } catch (e) {
    if (e instanceof GarminError && e.kind === "auth") await markError(admin, userId);
    throw e;
  }

  const { items, skipped } = await fetchActivities(token, days);
  const mapped = items.map((a) => mapGarminActivity(a, userId));
  let rows = mapped.filter((r): r is NonNullable<typeof r> => r !== null);
  const dropped = skipped + (mapped.length - rows.length);

  if (rows.length) {
    const { data: known } = await admin.from("activities").select("external_id")
      .eq("user_id", userId).eq("source", "garmin").in("external_id", rows.map((r) => r.external_id));
    const seen = new Set((known ?? []).map((k) => k.external_id as string));
    rows = rows.filter((r) => !seen.has(r.external_id));
  }

  let added = 0;
  if (rows.length) {
    // Ignore rows that collide with an existing activity of the same type and start (e.g. one logged by hand).
    const { data, error } = await admin.from("activities")
      .upsert(rows, { onConflict: "user_id,activity_type,started_at", ignoreDuplicates: true }).select("id");
    if (error) {
      console.error("garmin sync insert failed", { code: error.code, message: error.message });
      throw new GarminError("We couldn't save your Garmin activities.", "unexpected");
    }
    added = data?.length ?? 0;
  }

  await admin.from("integrations").update({ status: "connected", last_synced_at: new Date().toISOString() })
    .eq("user_id", userId).eq("provider", "garmin");
  return { added, skipped: dropped };
}

// ---------- what the AI planner receives ----------

/**
 * Garmin summary for the plan generator: 4 weeks of load, recent sessions, longest run, recovery signals.
 * Only numbers, dates and activity types go in. Free text from Garmin (activity names) is deliberately left out.
 * Returns null when the user hasn't connected Garmin or consented to sharing it with the AI.
 */
export async function getGarminPlannerContext(admin: SupabaseClient, userId: string): Promise<GarminSummary | null> {
  const { data: integ } = await admin.from("integrations").select("status, consented_at")
    .eq("user_id", userId).eq("provider", "garmin").maybeSingle();
  if (integ?.status !== "connected" || !integ.consented_at) return null;

  const since = new Date(Date.now() - 28 * 86_400_000).toISOString();
  const { data: rows } = await admin.from("activities")
    .select("activity_type, started_at, duration_seconds, distance_meters, avg_heart_rate")
    .eq("user_id", userId).eq("source", "garmin").gte("started_at", since).order("started_at", { ascending: false });

  let recovery: GarminRecovery = null;
  try {
    recovery = await fetchRecovery(await getAccessToken(await loadApiKey(admin, userId)));
  } catch { /* plan without recovery data */ }

  return summarizeGarmin(rows ?? [], recovery);
}
