import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ActivityForm } from "@/components/activity-form";
import { parseUnits } from "@/lib/units";

export const metadata: Metadata = { title: "Add activity" };

export default async function NewActivityPage() {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("timezone,unit_system").eq("id", user.id).single();
  return (
    <div className="stack">
      <p><Link href="/activities">Back to activities</Link></p>
      <h1>Add activity</h1>
      <div className="panel"><ActivityForm timezone={profile?.timezone ?? "UTC"} units={parseUnits(profile?.unit_system)} /></div>
    </div>
  );
}
