import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { SessionDetails } from "@/components/session-details";
import { ACTIVITY_TYPES, GOALS } from "@/lib/constants";
import { formatDistance, formatDuration, parseUnits } from "@/lib/units";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile?.onboarded_at) redirect("/onboarding");

  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const [{ data: recent, error: recentErr }, { data: summaries }, { data: plan }] = await Promise.all([
    supabase.from("activities").select("id,activity_type,title,started_at,duration_seconds,distance_meters,perceived_effort")
      .order("started_at", { ascending: false }).limit(5),
    supabase.from("daily_summaries").select("summary_date,activity_count,total_duration_seconds,total_distance_meters,load_estimate")
      .gte("summary_date", since),
    supabase.from("plans").select("id,start_date,summary,generator,disclaimer,data_notes,plan_sessions(*)")
      .eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const week = (summaries ?? []).reduce(
    (t, s) => ({
      sessions: t.sessions + s.activity_count,
      minutes: t.minutes + Math.round(s.total_duration_seconds / 60),
      meters: t.meters + Number(s.total_distance_meters ?? 0),
    }),
    { sessions: 0, minutes: 0, meters: 0 },
  );
  const units = parseUnits(profile.unit_system);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: profile.timezone, weekday: "short", month: "short", day: "numeric" });
  const sessions = [...(plan?.plan_sessions ?? [])].sort((a, b) => a.day_index - b.day_index);

  return (
    <div className="stack">
      <div>
        <h1>{profile.display_name ? `Hi, ${profile.display_name}` : "Dashboard"}</h1>
        <p className="muted">Goal: {profile.goal_details || GOALS[profile.primary_goal as keyof typeof GOALS] || "Not set"}</p>
      </div>

      <section className="panel" aria-labelledby="plan-h">
        <h2 id="plan-h">Your next 3 days</h2>
        {sessions.length === 0 ? (
          <div className="empty">
            <p>No plan yet. Your 3-day plan will appear here once it&rsquo;s generated.</p>
          </div>
        ) : (
          <>
            {plan?.summary && <p>{plan.summary}</p>}
            <ol className="list">
              {sessions.map((s) => (
                <li key={s.id}>
                  <div>
                    <h3>{fmt.format(new Date(`${s.session_date}T12:00:00Z`))}: {s.title}</h3>
                    <SessionDetails session={s} units={units} />
                    <p>{s.description}</p>
                    <p className="small muted"><strong>Why this fits:</strong> {s.rationale}</p>
                  </div>
                  <span className="tag">{s.session_type === "rest" ? "Rest" : formatDuration((s.duration_minutes ?? 0) * 60)}</span>
                </li>
              ))}
            </ol>
            {plan?.disclaimer && <p className="small muted">{plan.disclaimer}</p>}
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="week-h">
        <h2 id="week-h">Last 7 days</h2>
        <dl className="stats">
          <div><dt>Activities</dt><dd>{week.sessions}</dd></div>
          <div><dt>Active minutes</dt><dd>{week.minutes}</dd></div>
          <div><dt>Distance logged</dt><dd>{week.meters > 0 ? formatDistance(week.meters, units) : "—"}</dd></div>
        </dl>
      </section>

      <section className="panel" aria-labelledby="recent-h">
        <div className="row between">
          <h2 id="recent-h">Recent activity</h2>
          <Link href="/activities">View all</Link>
        </div>
        {recentErr ? (
          <div className="notice error" role="alert">We couldn&rsquo;t load your recent activity. Refresh to try again.</div>
        ) : !recent?.length ? (
          <div className="empty">
            <p className="muted">Nothing logged yet.</p>
            <Link className="btn" href="/activities/new">Add an activity</Link>
          </div>
        ) : (
          <ul className="list">
            {recent.map((a) => (
              <li key={a.id}>
                <span>{a.title} <span className="tag">{ACTIVITY_TYPES[a.activity_type as keyof typeof ACTIVITY_TYPES]}</span></span>
                <span className="muted">{fmt.format(new Date(a.started_at))} · {Math.round(a.duration_seconds / 60)} min</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
