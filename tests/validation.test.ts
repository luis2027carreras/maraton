import { describe, expect, it } from "vitest";
import { activitySchema, formToObject, passwordSchema, profileSchema, unitsSchema } from "@/lib/validation";

const baseProfile = {
  primary_goal: "build_strength", experience_level: "beginner", training_days: ["1", "3", "3"],
  goal_details: "  Run a sub-2:00 half marathon on April 12  ", equipment: [], preferred_activities: ["run"], avoided_activities: ["swim"],
  limitations: "", timezone: "Europe/Paris",
};

describe("profileSchema", () => {
  it("accepts valid input, dedupes and sorts days, blanks optional text", () => {
    const r = profileSchema.parse({ ...baseProfile, training_days: ["3", "1", "3"] });
    expect(r.training_days).toEqual([1, 3]);
    expect(r.limitations).toBeNull();
    expect(r.goal_details).toBe("Run a sub-2:00 half marathon on April 12");
  });
  it("has no session length field any more", () => {
    expect("session_minutes" in profileSchema.parse(baseProfile)).toBe(false);
  });
  it("treats a blank goal as none and caps its length", () => {
    expect(profileSchema.parse({ ...baseProfile, goal_details: "   " }).goal_details).toBeNull();
    expect(profileSchema.safeParse({ ...baseProfile, goal_details: "x".repeat(1001) }).success).toBe(false);
  });
  it("requires at least one training day", () => {
    expect(profileSchema.safeParse({ ...baseProfile, training_days: [] }).success).toBe(false);
  });
  it("rejects unknown enums", () => {
    expect(profileSchema.safeParse({ ...baseProfile, primary_goal: "get_huge" }).success).toBe(false);
  });
  it("rejects an activity that is both preferred and avoided", () => {
    expect(profileSchema.safeParse({ ...baseProfile, avoided_activities: ["run"] }).success).toBe(false);
  });
  it("falls back to UTC for an invalid timezone", () => {
    expect(profileSchema.parse({ ...baseProfile, timezone: "Mars/Olympus" }).timezone).toBe("UTC");
  });
});

describe("activitySchema", () => {
  const base = { activity_type: "run", title: " Easy run ", started_at: "2026-12-18T07:00", duration_minutes: "35",
    distance: "", distance_unit: "metric", avg_heart_rate: "", perceived_effort: "4", notes: "" };
  it("treats blank optional numbers as missing", () => {
    const r = activitySchema.parse(base);
    expect(r.distance).toBeUndefined();
    expect(r.avg_heart_rate).toBeUndefined();
    expect(r.perceived_effort).toBe(4);
    expect(r.title).toBe("Easy run");
  });
  it.each([
    ["zero duration", { duration_minutes: "0" }],
    ["over 24h", { duration_minutes: "1441" }],
    ["effort 11", { perceived_effort: "11" }],
    ["heart rate 20", { avg_heart_rate: "20" }],
    ["negative distance", { distance: "-1" }],
    ["distance over 1000 km", { distance: "1000.1" }],
    ["distance over 1000 km in miles", { distance: "700", distance_unit: "imperial" }],
    ["unknown distance unit", { distance_unit: "furlongs" }],
    ["bad datetime", { started_at: "yesterday" }],
    ["unknown type", { activity_type: "skydiving" }],
    ["empty title", { title: "  " }],
  ])("rejects %s", (_n, patch) => {
    expect(activitySchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });
});

describe("distance units", () => {
  const base = { activity_type: "run", title: "Run", started_at: "2026-12-18T07:00", duration_minutes: "35", distance: "5", distance_unit: "imperial" };
  it("keeps the number and the unit it was typed in", () => {
    const r = activitySchema.parse(base);
    expect(r.distance).toBe(5);
    expect(r.distance_unit).toBe("imperial");
  });
  it("defaults to metric when no unit is sent", () => {
    const { distance_unit: _u, ...rest } = base;
    expect(activitySchema.parse(rest).distance_unit).toBe("metric");
  });
  it("validates the units toggle value", () => {
    expect(unitsSchema.safeParse("imperial").success).toBe(true);
    expect(unitsSchema.safeParse("metric").success).toBe(true);
    expect(unitsSchema.safeParse("nautical").success).toBe(false);
  });
});

describe("helpers", () => {
  it("formToObject collects array keys and drops blank id", () => {
    const fd = new FormData();
    fd.append("training_days", "1"); fd.append("training_days", "2"); fd.append("id", "");
    const o = formToObject(fd, ["training_days", "equipment"]);
    expect(o.training_days).toEqual(["1", "2"]);
    expect(o.equipment).toEqual([]);
    expect("id" in o).toBe(false);
  });
  it("enforces password length", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("long-enough-pass").success).toBe(true);
  });
});
