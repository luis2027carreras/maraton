import { z } from "zod";
import {
  ACTIVITY_TYPES, EQUIPMENT, EXPERIENCE, GOALS, keysOf,
} from "./constants";
import { isValidTimeZone } from "./time";
import { UNIT_KEYS, distanceToMeters } from "./units";

const emptyToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);
const optionalNumber = (min: number, max: number, int = false) =>
  z.preprocess(
    emptyToUndefined,
    (int ? z.coerce.number().int() : z.coerce.number()).min(min).max(max).optional(),
  );

// ---------- auth ----------
export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use 128 characters or fewer.");

export const signUpSchema = z.object({ email: emailSchema, password: passwordSchema });
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const resetRequestSchema = z.object({ email: emailSchema });
export const updatePasswordSchema = z.object({ password: passwordSchema });

// ---------- profile / onboarding ----------
export const profileSchema = z
  .object({
    display_name: z.string().trim().max(60, "Keep your name under 60 characters.").optional()
      .transform((v) => (v ? v : null)),
    primary_goal: z.enum(keysOf(GOALS), { errorMap: () => ({ message: "Choose a goal." }) }),
    experience_level: z.enum(keysOf(EXPERIENCE), { errorMap: () => ({ message: "Choose your experience level." }) }),
    training_days: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, "Pick at least one training day.")
      .transform((a) => [...new Set(a)].sort((x, y) => x - y)),
    goal_details: z.string().trim().max(1000, "Keep your goal under 1000 characters.").optional()
      .transform((v) => (v ? v : null)),
    equipment: z.array(z.enum(keysOf(EQUIPMENT))).default([]),
    preferred_activities: z.array(z.enum(keysOf(ACTIVITY_TYPES))).default([]),
    avoided_activities: z.array(z.enum(keysOf(ACTIVITY_TYPES))).default([]),
    limitations: z.string().trim().max(500, "Keep this under 500 characters.").optional()
      .transform((v) => (v ? v : null)),
    timezone: z.string().default("UTC").transform((tz) => (isValidTimeZone(tz) ? tz : "UTC")),
  })
  .refine((p) => !p.preferred_activities.some((a) => p.avoided_activities.includes(a)), {
    message: "An activity can't be both enjoyed and avoided.",
    path: ["avoided_activities"],
  });
export type ProfileInput = z.infer<typeof profileSchema>;

export const unitsSchema = z.enum(UNIT_KEYS);

// ---------- activities ----------
export const activitySchema = z
  .object({
    id: z.string().uuid().optional(),
    activity_type: z.enum(keysOf(ACTIVITY_TYPES), { errorMap: () => ({ message: "Choose an activity type." }) }),
    title: z.string().trim().min(1, "Add a short title.").max(100, "Keep the title under 100 characters."),
    started_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a start date and time."),
    duration_minutes: z.coerce.number().min(1, "Duration must be at least 1 minute.").max(1440, "Duration can't exceed 24 hours."),
    /** In the unit named by distance_unit (what the person saw on the form). */
    distance: optionalNumber(0, 1000),
    distance_unit: z.enum(UNIT_KEYS).default("metric"),
    avg_heart_rate: optionalNumber(30, 230, true),
    perceived_effort: optionalNumber(1, 10, true),
    notes: z.string().trim().max(1000, "Keep notes under 1000 characters.").optional()
      .transform((v) => (v ? v : null)),
  })
  .refine((a) => a.distance == null || distanceToMeters(a.distance, a.distance_unit) <= 1_000_000, {
    message: "That distance is too large.",
    path: ["distance"],
  });
export type ActivityInput = z.infer<typeof activitySchema>;

// ---------- helpers ----------
/** FormData → plain object; keys in `arrayKeys` collect every value. Blank "id" is dropped. */
export function formToObject(fd: FormData, arrayKeys: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    if (key.startsWith("$ACTION")) continue; // Next.js internals
    out[key] = arrayKeys.includes(key) ? fd.getAll(key) : fd.get(key);
  }
  for (const k of arrayKeys) if (!(k in out)) out[k] = [];
  if (out.id === "") delete out.id;
  return out;
}

export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
