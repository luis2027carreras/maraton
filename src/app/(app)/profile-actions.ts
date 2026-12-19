"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { fieldErrors, formToObject, profileSchema, unitsSchema } from "@/lib/validation";
import { createAdminClient } from "@/lib/supabase/admin";

type DbError = { code?: string; message?: string; details?: string; hint?: string };

/** Logs the full database error server-side. In development the reason is also shown in the form. */
function saveFailed(error: DbError): ActionState {
  console.error("saveProfile failed", { code: error.code, message: error.message, details: error.details, hint: error.hint });
  if (process.env.NODE_ENV !== "production") {
    const outOfDate = error.code === "PGRST204" || error.code === "42703";
    return {
      error: `We couldn't save your preferences. [${error.code ?? "no code"}] ${error.message ?? ""}` +
        (outOfDate ? " — your database is missing a column. Apply every file in supabase/migrations (e.g. `supabase db push`)." : ""),
    };
  }
  return { error: "We couldn't save your preferences. Try again." };
}

export async function saveProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const parsed = profileSchema.safeParse(
    formToObject(fd, ["training_days", "equipment", "preferred_activities", "avoided_activities"]),
  );
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error) };

  const { data: existing } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle();
  const firstTime = !existing?.onboarded_at;

  const payload = {
    ...parsed.data,
    ...(firstTime ? { onboarded_at: new Date().toISOString() } : {}),
  };

  const { data: updated, error } = await supabase.from("profiles").update(payload).eq("id", user.id).select("id");
  if (error) return saveFailed(error);

  if (!updated?.length) {
    // No profile row (for example the account was created before the signup trigger existed).
    // Browser roles can't insert into profiles, so create it server-side.
    const admin = createAdminClient();
    const { error: upsertError } = await admin.from("profiles").upsert({ id: user.id, ...payload }, { onConflict: "id" });
    if (upsertError) return saveFailed(upsertError);
    await admin.from("integrations").upsert(
      { user_id: user.id, provider: "garmin" },
      { onConflict: "user_id,provider", ignoreDuplicates: true },
    );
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
