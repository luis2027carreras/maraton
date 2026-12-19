import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ActivityForm } from "@/components/activity-form";
import { parseUnits } from "@/lib/units";

export const metadata: Metadata = { title: "Edit activity" };

export default async function EditActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user } = await requireUser();
  // RLS also guarantees this only returns the signed-in user's row.
  const [{ data: activity }, { data: profile }] = await Promise.all([
    supabase.from("activities").select("*").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("timezone,unit_system").eq("id", user.id).single(),
  ]);
  if (!activity) notFound();
  return (
    <div className="stack">
      <p><Link href="/activities">Back to activities</Link></p>
      <h1>Edit activity</h1>
      <div className="panel"><ActivityForm activity={activity} timezone={profile?.timezone ?? "UTC"} units={parseUnits(profile?.unit_system)} /></div>
    </div>
  );
}
