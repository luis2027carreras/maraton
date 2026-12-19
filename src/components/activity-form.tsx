import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { ACTIVITY_TYPES } from "@/lib/constants";
import { utcToLocalInput } from "@/lib/time";
import { distanceInputValue, distanceUnitLabel, type Units } from "@/lib/units";
import { saveActivity } from "@/app/(app)/activities/actions";

export type ActivityRow = {
  id: string; activity_type: string; title: string; started_at: string; duration_seconds: number;
  distance_meters: number | null; avg_heart_rate: number | null; perceived_effort: number | null; notes: string | null;
};

const LABELS = {
  activity_type: "Type", title: "Title", started_at: "Start", duration_minutes: "Duration",
  distance: "Distance", avg_heart_rate: "Average heart rate", perceived_effort: "Effort", notes: "Notes",
};

export function ActivityForm({ activity, timezone, units }: { activity?: ActivityRow; timezone: string; units: Units }) {
  return (
    <ActionForm action={saveActivity} submitLabel={activity ? "Save changes" : "Add activity"} labels={LABELS}>
      {activity && <input type="hidden" name="id" value={activity.id} />}
      {/* The unit the person saw when typing the distance. The server converts using this, not the live setting. */}
      <input type="hidden" name="distance_unit" value={units} />
      <div className="grid2">
        <Field label="Type" name="activity_type">
          <select id="activity_type" name="activity_type" required defaultValue={activity?.activity_type ?? ""}>
            <option value="" disabled>Choose a type</option>
            {Object.entries(ACTIVITY_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Title" name="title">
          <input id="title" name="title" type="text" required maxLength={100} defaultValue={activity?.title ?? ""} />
        </Field>
        <Field label="Start" name="started_at" hint={`Local time (${timezone}).`}>
          <input id="started_at" name="started_at" type="datetime-local" required aria-describedby="started_at-hint"
            defaultValue={activity ? utcToLocalInput(activity.started_at, timezone) : ""} />
        </Field>
        <Field label="Duration (minutes)" name="duration_minutes">
          <input id="duration_minutes" name="duration_minutes" type="number" inputMode="decimal" required min={1} max={1440} step="any"
            defaultValue={activity ? Math.round(activity.duration_seconds / 60) : ""} />
        </Field>
        <Field label={`Distance in ${distanceUnitLabel(units)} (optional)`} name="distance">
          {/* key: switching units remounts the input so a number typed in one unit is never read as the other */}
          <input key={units} id="distance" name="distance" type="number" inputMode="decimal" min={0} max={1000} step="any"
            defaultValue={activity?.distance_meters != null ? distanceInputValue(Number(activity.distance_meters), units) : ""} />
        </Field>
        <Field label="Average heart rate, bpm (optional)" name="avg_heart_rate">
          <input id="avg_heart_rate" name="avg_heart_rate" type="number" inputMode="numeric" min={30} max={230}
            defaultValue={activity?.avg_heart_rate ?? ""} />
        </Field>
        <Field label="Effort, 1 to 10 (optional)" name="perceived_effort" hint="1 is very easy, 10 is all-out.">
          <input id="perceived_effort" name="perceived_effort" type="number" inputMode="numeric" min={1} max={10}
            defaultValue={activity?.perceived_effort ?? ""} aria-describedby="perceived_effort-hint" />
        </Field>
      </div>
      <Field label="Notes (optional)" name="notes">
        <textarea id="notes" name="notes" maxLength={1000} defaultValue={activity?.notes ?? ""} />
      </Field>
    </ActionForm>
  );
}
