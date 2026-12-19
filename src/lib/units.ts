// Unit helpers. Dependency-free so they are easy to test.
//
// Everything is STORED in metric base units (meters, seconds, seconds per km).
// Units only matter when reading user input and when formatting for display.

export type Units = "metric" | "imperial";
export const UNIT_KEYS = ["metric", "imperial"] as const;

export const KM_PER_MILE = 1.609344;
export const METERS_PER_YARD = 0.9144;

/** Activities where a plan must always give a distance and a pace or speed. */
export const DISTANCE_ACTIVITIES = ["run", "walk", "ride", "swim", "hike", "row"] as const;

export function isDistanceActivity(type: string | null | undefined): boolean {
  return (DISTANCE_ACTIVITIES as readonly string[]).includes(type ?? "");
}

/** Anything that isn't exactly "imperial" is metric. */
export function parseUnits(v: unknown): Units {
  return v === "imperial" ? "imperial" : "metric";
}

// ---------- distance in/out ----------

export function distanceToMeters(value: number, units: Units): number {
  return units === "imperial" ? value * KM_PER_MILE * 1000 : value * 1000;
}

export function metersToDistance(meters: number, units: Units): number {
  return units === "imperial" ? meters / 1000 / KM_PER_MILE : meters / 1000;
}

/** Value to pre-fill in a distance input (2 decimals). */
export function distanceInputValue(meters: number, units: Units): number {
  return Math.round(metersToDistance(meters, units) * 100) / 100;
}

export function distanceUnitLabel(units: Units): "km" | "mi" {
  return units === "imperial" ? "mi" : "km";
}

const int = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Human-readable distance. Swimming uses m / yd and rowing always uses meters,
 * because that is how those sports measure. Everything else uses km / mi.
 */
export function formatDistance(meters: number, units: Units, activity?: string | null): string {
  if (!Number.isFinite(meters) || meters < 0) return "—";
  if (activity === "row") return `${int(meters)} m`;
  if (activity === "swim") {
    return units === "imperial" ? `${int(meters / METERS_PER_YARD)} yd` : `${int(meters)} m`;
  }
  if (units === "metric") {
    return meters < 1000 ? `${int(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
  }
  const mi = metersToDistance(meters, "imperial");
  return mi < 1 ? `${mi.toFixed(2)} mi` : `${mi.toFixed(1)} mi`;
}

// ---------- time ----------

function mmss(totalSeconds: number): string {
  const t = Math.round(totalSeconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) return s % 60 === 0 ? `${s / 60} min` : `${mmss(s)} min`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (m === 60) return `${h + 1} h`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")} min`;
}

// ---------- pace / speed ----------
// Canonical form: seconds per kilometer. Rides show as speed; swims per 100 m / 100 yd;
// rows per 500 m; everything else as min per km / mi.

export function paceFromDistanceDuration(meters: number, seconds: number): number | null {
  if (!(meters > 0) || !(seconds > 0)) return null;
  return seconds / (meters / 1000);
}

export function paceLabel(activity?: string | null): "speed" | "pace" {
  return activity === "ride" ? "speed" : "pace";
}

export function formatPace(secPerKm: number, units: Units, activity?: string | null): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return "—";
  switch (activity) {
    case "ride": {
      const kmh = 3600 / secPerKm;
      return units === "imperial" ? `${(kmh / KM_PER_MILE).toFixed(1)} mph` : `${kmh.toFixed(1)} km/h`;
    }
    case "swim":
      return units === "imperial"
        ? `${mmss((secPerKm / 10) * METERS_PER_YARD)} /100 yd`
        : `${mmss(secPerKm / 10)} /100 m`;
    case "row":
      return `${mmss(secPerKm / 2)} /500 m`;
    default:
      return units === "imperial" ? `${mmss(secPerKm * KM_PER_MILE)} /mi` : `${mmss(secPerKm)} /km`;
  }
}
