import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ACTIVITY_TYPES } from "@/lib/constants";
import {
  formatDistance, formatPace, isDistanceActivity, paceFromDistanceDuration, paceLabel, parseUnits, type Units,
} from "@/lib/units";
import { deleteActivity } from "./actions";

export const metadata: Metadata = { title: "Activities" };

/** Average pace or speed from logged distance and time (rides as speed, swims per 100 m, and so on). */
function paceCell(
  a: { activity_type: string; distance_meters: number | null; duration_seconds: number },
  units: Units,
) {
  const pace = isDistanceActivity(a.activity_type)
    ? paceFromDistanceDuration(Number(a.distance_meters ?? 0), a.duration_seconds)
    : null;
  if (pace == null) return "—";
  return <><span className="sr-only">Average {paceLabel(a.activity_type)} </span>{formatPace(pace, units, a.activity_type)}</>;
}

export default async function ActivitiesPage() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: activities, error }] = await Promise.all([
    supabase.from("profiles").select("timezone,unit_system").eq("id", user.id).single(),
    supabase.from("activities").select("id,activity_type,title,started_at,duration_seconds,distance_meters,avg_heart_rate,perceived_effort,source")
      .order("started_at", { ascending: false }).limit(100),
  ]);
  const tz = profile?.timezone ?? "UTC";
  const units = parseUnits(profile?.unit_system);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="stack">
      <div className="row between">
        <h1>Activities</h1>
        <Link className="btn" href="/activities/new">Add activity</Link>
      </div>

      {error ? (
        <div className="notice error" role="alert">We couldn&rsquo;t load your activities. Refresh the page to try again.</div>
      ) : !activities?.length ? (
        <div className="empty">
          <h2>No activities yet</h2>
          <p className="muted">Log a recent workout so your plan can build on what you&rsquo;ve actually been doing.</p>
          <Link className="btn" href="/activities/new">Add your first activity</Link>
        </div>
      ) : (
        <div className="panel table-wrap">
          <table>
            <caption className="small muted" style={{ textAlign: "left", paddingBottom: ".5rem" }}>Most recent 100 activities. Times are in {tz}.</caption>
            <thead>
              <tr><th scope="col">Date</th><th scope="col">Activity</th><th scope="col">Duration</th><th scope="col">Distance</th><th scope="col">Pace / speed</th><th scope="col">Effort</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {activities.map((a) => (
                <tr key={a.id}>
                  <td>{fmt.format(new Date(a.started_at))}</td>
                  <td>{a.title} <span className="tag">{ACTIVITY_TYPES[a.activity_type as keyof typeof ACTIVITY_TYPES] ?? a.activity_type}</span>
                    {a.source === "sample" && <> <span className="tag">Sample</span></>}</td>
                  <td>{Math.round(a.duration_seconds / 60)} min</td>
                  <td>{a.distance_meters != null ? formatDistance(Number(a.distance_meters), units, a.activity_type) : "—"}</td>
                  <td>{paceCell(a, units)}</td>
                  <td>{a.perceived_effort != null ? `${a.perceived_effort}/10` : "—"}</td>
                  <td>
                    <div className="row">
                      <Link href={`/activities/${a.id}`} aria-label={`Edit ${a.title}`}>Edit</Link>
                      <form action={deleteActivity}>
                        <input type="hidden" name="id" value={a.id} />
                        <button className="btn link" type="submit" aria-label={`Delete ${a.title}`}>Delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
