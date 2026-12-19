import { setUnits } from "@/app/(app)/profile-actions";
import type { Units } from "@/lib/units";

const OPTIONS: { value: Units; text: string; label: string }[] = [
  { value: "metric", text: "km", label: "Use kilometers, minutes per km and km/h" },
  { value: "imperial", text: "mi", label: "Use miles, minutes per mile and mph" },
];

/** Two-button switch. Works without JavaScript: each button submits the form with its value. */
export function UnitToggle({ units }: { units: Units }) {
  return (
    <form action={setUnits} className="unit-toggle" role="group" aria-label="Distance units">
      {OPTIONS.map((o) => (
        <button key={o.value} type="submit" name="units" value={o.value}
          aria-pressed={units === o.value} aria-label={o.label}>
          {o.text}
        </button>
      ))}
    </form>
  );
}
