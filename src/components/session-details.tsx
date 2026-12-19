import { formatStep, parseSteps } from "@/lib/plan";
import {
  formatDistance, formatDuration, formatPace, isDistanceActivity, paceLabel, type Units,
} from "@/lib/units";

export type PlanSessionRow = {
  session_type: string;
  activity_type: string | null;
  duration_minutes: number | null;
  intensity: string | null;
  distance_meters: number | null;
  target_pace_sec_per_km: number | null;
  workout_steps: unknown;
};

const INTENSITY = { easy: "Easy", moderate: "Moderate", hard: "Hard" } as const;

/** Distance, total time, target pace or speed, and the specific workout, in the person's units. */
export function SessionDetails({ session: s, units }: { session: PlanSessionRow; units: Units }) {
  if (s.session_type === "rest") return null;
  const steps = parseSteps(s.workout_steps).map((st) => formatStep(st, units, s.activity_type));
  const label = paceLabel(s.activity_type);
  const facts: [string, string][] = [];
  if (s.distance_meters != null) facts.push(["Distance", formatDistance(Number(s.distance_meters), units, s.activity_type)]);
  if (s.duration_minutes) facts.push(["Time", formatDuration(s.duration_minutes * 60)]);
  if (s.target_pace_sec_per_km != null && isDistanceActivity(s.activity_type)) {
    facts.push([`Target ${label}`, formatPace(Number(s.target_pace_sec_per_km), units, s.activity_type)]);
  }
  if (s.intensity) facts.push(["Effort", INTENSITY[s.intensity as keyof typeof INTENSITY] ?? s.intensity]);

  return (
    <>
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {steps.length > 0 && (
        <ol className="steps" aria-label="Workout">
          {steps.map((st, i) => (
            <li key={i}>
              <strong>{st.label}</strong>
              {st.text && <>: {st.text}</>}
              {st.detail && <span className="muted"> ({st.detail})</span>}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
