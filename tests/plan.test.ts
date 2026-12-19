import { describe, expect, it } from "vitest";
import { buildPlannerInput, formatStep, parseSteps, planSessionSchema } from "@/lib/plan";

const run = {
  day_index: 0, session_date: "2026-12-20", session_type: "workout", activity_type: "run", title: "Tempo run",
  duration_minutes: 47, intensity: "moderate", distance_meters: 8500, target_pace_sec_per_km: 335,
  workout_steps: [
    { label: "Warm-up", distance_meters: 2000, pace_sec_per_km: 380 },
    { label: "Tempo", distance_meters: 5000, pace_sec_per_km: 300 },
  ],
};
const strength = {
  day_index: 1, session_date: "2026-12-21", session_type: "workout", activity_type: "strength", title: "Dumbbells",
  duration_minutes: 40, workout_steps: [{ label: "Goblet squat", reps: 3, detail: "10 reps" }],
};

describe("planSessionSchema", () => {
  it("accepts a complete distance workout and a complete strength workout", () => {
    expect(planSessionSchema.safeParse(run).success).toBe(true);
    expect(planSessionSchema.safeParse(strength).success).toBe(true);
  });
  it("accepts a rest day with nothing else", () => {
    expect(planSessionSchema.safeParse({ day_index: 2, session_date: "2026-12-22", session_type: "rest", title: "Rest" }).success).toBe(true);
  });
  it.each([
    ["no distance on a run", { distance_meters: null }],
    ["no target pace on a run", { target_pace_sec_per_km: null }],
    ["no workout steps", { workout_steps: [] }],
    ["no total time", { duration_minutes: null }],
    ["no activity type", { activity_type: null }],
    ["a run step with no pace", { workout_steps: [{ label: "Tempo", distance_meters: 5000 }] }],
    ["a run step with no distance or time", { workout_steps: [{ label: "Tempo", pace_sec_per_km: 300 }] }],
  ])("rejects %s", (_n, patch) => {
    expect(planSessionSchema.safeParse({ ...run, ...patch }).success).toBe(false);
  });
  it("does not demand a distance for strength", () => {
    expect(planSessionSchema.safeParse({ ...strength, distance_meters: null, target_pace_sec_per_km: null }).success).toBe(true);
  });
  it("allows long sessions now that there is no session-length preference", () => {
    expect(planSessionSchema.safeParse({ ...run, duration_minutes: 240 }).success).toBe(true);
  });
  it("requires distance and pace on recovery sessions of distance sports too", () => {
    expect(planSessionSchema.safeParse({ ...run, session_type: "recovery", distance_meters: null }).success).toBe(false);
  });
});

describe("formatStep", () => {
  it("shows reps, distance and pace in the chosen units", () => {
    const step = { label: "Repeat", reps: 6, distance_meters: 800, pace_sec_per_km: 265, detail: "90 s jog" };
    expect(formatStep(step, "metric", "run")).toEqual({ label: "Repeat", text: "6 × 800 m @ 4:25 /km", detail: "90 s jog" });
    expect(formatStep(step, "imperial", "run").text).toBe("6 × 0.50 mi @ 7:06 /mi");
  });
  it("shows time steps and strength sets", () => {
    expect(formatStep({ label: "Plank", reps: 3, duration_seconds: 40 }, "metric", "strength").text).toBe("3 × 40 s");
    expect(formatStep({ label: "Squat", reps: 3, detail: "10 reps" }, "metric", "strength").text).toBe("3 sets");
  });
  it("shows ride steps as speed", () => {
    expect(formatStep({ label: "Steady", reps: 1, distance_meters: 20000, pace_sec_per_km: 138.5 }, "imperial", "ride").text)
      .toBe("12.4 mi @ 16.2 mph");
  });
});

describe("parseSteps", () => {
  it("returns no steps for malformed jsonb instead of throwing", () => {
    expect(parseSteps("nope")).toEqual([]);
    expect(parseSteps([{ nonsense: true }])).toEqual([]);
    expect(parseSteps(null)).toEqual([]);
  });
});

describe("buildPlannerInput", () => {
  const profile = {
    primary_goal: "improve_endurance", goal_details: "  Run a half marathon in under 1:55 on April 12  ",
    experience_level: "intermediate", training_days: [1, 3, 6], equipment: ["bike"],
    preferred_activities: ["run"], avoided_activities: ["swim"], limitations: null,
  };
  it("sends the person's own goal text and no session length", () => {
    const input = buildPlannerInput(profile);
    expect(input.goal.specific).toBe("Run a half marathon in under 1:55 on April 12");
    expect(input.goal.category).toBe("Improve endurance");
    expect(input.training_days).toEqual(["Monday", "Wednesday", "Saturday"]);
    expect(JSON.stringify(input)).not.toMatch(/session_minutes|session length/i);
  });
  it("sends null when no specific goal was given", () => {
    expect(buildPlannerInput({ ...profile, goal_details: "   " }).goal.specific).toBeNull();
  });
});
