import { ActionForm } from "@/components/action-form";
import { Choice, Field, Group } from "@/components/ui";
import { TimezoneField } from "@/components/timezone-field";
import { ACTIVITY_TYPES, DAY_NAMES, DAY_ORDER, EQUIPMENT, EXPERIENCE, GOALS } from "@/lib/constants";
import { saveProfile } from "@/app/(app)/profile-actions";

export type ProfileRow = {
  display_name: string | null;
  primary_goal: string | null;
  goal_details: string | null;
  experience_level: string | null;
  training_days: number[];
  equipment: string[];
  preferred_activities: string[];
  avoided_activities: string[];
  limitations: string | null;
  timezone: string;
  onboarded_at: string | null;
};

const LABELS = {
  display_name: "Name", primary_goal: "Goal", goal_details: "Your specific goal", experience_level: "Experience", training_days: "Training days",
  equipment: "Equipment", preferred_activities: "Enjoyed activities",
  avoided_activities: "Avoided activities", limitations: "Limitations",
};

export function ProfileForm({ profile, submitLabel }: { profile: ProfileRow; submitLabel: string }) {
  const entries = (o: Record<string, string>) => Object.entries(o);
  return (
    <ActionForm action={saveProfile} submitLabel={submitLabel} labels={LABELS}>
      <TimezoneField saved={profile.timezone} detect={!profile.onboarded_at} />
      <Field label="First name (optional)" name="display_name">
        <input id="display_name" name="display_name" type="text" maxLength={60} autoComplete="given-name"
          defaultValue={profile.display_name ?? ""} />
      </Field>

      <Group legend="Primary goal">
        {entries(GOALS).map(([v, l]) => (
          <Choice key={v} type="radio" name="primary_goal" value={v} label={l} checked={profile.primary_goal === v} required />
        ))}
      </Group>

      <Field label="Your specific goal (optional)" name="goal_details"
        hint="Be concrete: a distance, a time, an event, a date, and where you are now. This exact text is sent to the AI that builds your plan, and it decides how long and how hard your sessions are.">
        <textarea id="goal_details" name="goal_details" maxLength={1000} defaultValue={profile.goal_details ?? ""}
          placeholder="e.g. Run a half marathon in under 1:55 on April 12. I run 3 times a week and my longest run is 10 km."
          aria-describedby="goal_details-hint" />
      </Field>

      <Group legend="Experience level">
        {entries(EXPERIENCE).map(([v, l]) => (
          <Choice key={v} type="radio" name="experience_level" value={v} label={l} checked={profile.experience_level === v} required />
        ))}
      </Group>

      <Group legend="Days you can train" hint="Plans only ever schedule training on these days.">
        {DAY_ORDER.map((d) => (
          <Choice key={d} type="checkbox" name="training_days" value={d} label={DAY_NAMES[d]}
            checked={profile.training_days.includes(d)} />
        ))}
      </Group>

      <Group legend="Equipment you have" hint="Leave all unchecked if you only have your bodyweight.">
        {entries(EQUIPMENT).map(([v, l]) => (
          <Choice key={v} type="checkbox" name="equipment" value={v} label={l} checked={profile.equipment.includes(v)} />
        ))}
      </Group>

      <Group legend="Activities you enjoy">
        {entries(ACTIVITY_TYPES).filter(([v]) => v !== "other").map(([v, l]) => (
          <Choice key={v} type="checkbox" name="preferred_activities" value={v} label={l}
            checked={profile.preferred_activities.includes(v)} />
        ))}
      </Group>

      <Group legend="Activities to avoid" hint="These won't appear in your plans.">
        {entries(ACTIVITY_TYPES).filter(([v]) => v !== "other").map(([v, l]) => (
          <Choice key={v} type="checkbox" name="avoided_activities" value={v} label={l}
            checked={profile.avoided_activities.includes(v)} />
        ))}
      </Group>

      <Field label="Anything we should know? (optional)" name="limitations"
        hint="Only share what you're comfortable with. FitPlan gives general fitness guidance and can't assess injuries or medical conditions.">
        <textarea id="limitations" name="limitations" maxLength={500} defaultValue={profile.limitations ?? ""}
          aria-describedby="limitations-hint" />
      </Field>
    </ActionForm>
  );
}
