"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { fieldErrors, formToObject, profileSchema, unitsSchema } from "@/lib/validation";
import { createAdminClient } from "@/lib/supabase/admin";

export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const parsed = profileSchema.safeParse(
    formToObject(fd, ["training_days", "equipment", "preferred_activities", "avoided_activities"]),
  );
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };

  const { data: existing } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).single();
  const firstTime = !existing?.onboarded_at;

  const { error } = await supabase.from("profiles").update({
    ...parsed.data,
    ...(firstTime ? { onboarded_at: new Date().toISOString() } : {}),
  }).eq("id", user.id);
  if (error) {
    console.error("saveProfile failed", error.code);
    return { error: "We couldn't save your preferences. Try again." };
  }

  revalidatePath("/", "layout");
  if (firstTime) redirect("/dashboard");
  return { message: "Preferences saved." };
}

export async function deleteAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (fd.get("confirm") !== "DELETE") return { error: "Type DELETE to confirm." };
  try {
    // Cascades from auth.users remove every row this user owns.
    const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
    if (error) throw error;
  } catch (e) {
    console.error("deleteAccount failed", (e as { code?: string }).code);
    return { error: "We couldn't delete your account. Try again, or contact support." };
  }
  await supabase.auth.signOut();
  redirect("/sign-in");
}

/** Header toggle: km / min per km / km/h  <->  mi / min per mi / mph. Saved to the profile so it follows you across devices. */
export async function setUnits(fd: FormData): Promise<void> {
  const { supabase, user } = await requireUser();
  const parsed = unitsSchema.safeParse(fd.get("units"));
  if (!parsed.success) return;
  const { error } = await supabase.from("profiles").update({ unit_system: parsed.data }).eq("id", user.id);
  if (error) console.error("setUnits failed", error.code);
  revalidatePath("/", "layout");
}
