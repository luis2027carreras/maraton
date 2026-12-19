"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { activitySchema, fieldErrors, formToObject } from "@/lib/validation";
import { zonedToUtc } from "@/lib/time";
import { distanceInputValue, distanceToMeters } from "@/lib/units";

export async function saveActivity(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const parsed = activitySchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };
  const a = parsed.data;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const startedAt = zonedToUtc(a.started_at, profile?.timezone ?? "UTC");
  if (startedAt.getTime() > Date.now() + 24 * 3600 * 1000) {
    return { error: "Check the highlighted fields.", fieldErrors: { started_at: "Start time can't be in the future." } };
  }

  // Distance arrives in the unit shown on the form. Store meters.
  let distanceMeters: number | null = a.distance == null ? null : Math.round(distanceToMeters(a.distance, a.distance_unit) * 10) / 10;
  if (a.id && a.distance != null) {
    // The form shows a rounded value. If it's unchanged, keep the stored distance so that
    // editing only the title never nudges the distance by a few meters.
    const { data: existing } = await supabase.from("activities").select("distance_meters")
      .eq("id", a.id).eq("user_id", user.id).maybeSingle();
    if (existing?.distance_meters != null && distanceInputValue(Number(existing.distance_meters), a.distance_unit) === a.distance) {
      distanceMeters = Number(existing.distance_meters);
    }
  }

  const row = {
    activity_type: a.activity_type,
    title: a.title,
    started_at: startedAt.toISOString(),
    duration_seconds: Math.round(a.duration_minutes * 60),
    distance_meters: distanceMeters,
    avg_heart_rate: a.avg_heart_rate ?? null,
    perceived_effort: a.perceived_effort ?? null,
    notes: a.notes,
  };

  const { error } = a.id
    ? await supabase.from("activities").update(row).eq("id", a.id).eq("user_id", user.id)
    : await supabase.from("activities").insert({ ...row, user_id: user.id });

  if (error) {
    if (error.code === "23505") {
      return { error: "You already logged this activity.", fieldErrors: { started_at: "An activity of this type already starts at this time. Edit that entry instead." } };
    }
    console.error("saveActivity failed", error.code);
    return { error: "We couldn't save this activity. Try again." };
  }

  revalidatePath("/activities");
  revalidatePath("/dashboard");
  redirect("/activities");
}

export async function deleteActivity(fd: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(fd.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const { error } = await supabase.from("activities").delete().eq("id", id).eq("user_id", user.id);
  if (error) console.error("deleteActivity failed", error.code);
  revalidatePath("/activities");
  revalidatePath("/dashboard");
  redirect("/activities");
}
