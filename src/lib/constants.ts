export const GOALS = {
  build_strength: "Build strength",
  improve_endurance: "Improve endurance",
  general_fitness: "Stay generally fit",
  body_composition: "Change body composition",
  event_prep: "Prepare for an event",
  restart_habit: "Get back into a routine",
} as const;

export const EXPERIENCE = {
  beginner: "Beginner (under 1 year of regular training)",
  intermediate: "Intermediate (1 to 3 years)",
  advanced: "Advanced (3+ years)",
} as const;

export const EQUIPMENT = {
  none: "No equipment (bodyweight)",
  dumbbells: "Dumbbells",
  barbell: "Barbell and plates",
  kettlebell: "Kettlebells",
  resistance_bands: "Resistance bands",
  pull_up_bar: "Pull-up bar",
  bench: "Bench",
  gym_machines: "Gym machines",
  bike: "Bike or trainer",
  treadmill: "Treadmill",
  pool: "Pool access",
} as const;

export const ACTIVITY_TYPES = {
  run: "Run",
  walk: "Walk",
  ride: "Ride",
  swim: "Swim",
  strength: "Strength",
  hiit: "Interval training",
  yoga: "Yoga",
  mobility: "Mobility",
  hike: "Hike",
  row: "Row",
  other: "Other",
} as const;

export const DURATIONS = [20, 30, 45, 60, 75, 90] as const;

/** Sunday = 0, matching Date#getDay and Postgres extract(dow). */
export const DAY_NAMES = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export type Goal = keyof typeof GOALS;
export type Experience = keyof typeof EXPERIENCE;
export type EquipmentKey = keyof typeof EQUIPMENT;
export type ActivityType = keyof typeof ACTIVITY_TYPES;

/** Typed key tuple for z.enum(). */
export function keysOf<T extends Record<string, string>>(o: T) {
  return Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
}
