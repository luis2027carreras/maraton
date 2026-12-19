"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/crypto";
import { GarminError, getAccessToken, syncGarminForUser } from "@/lib/garmin";

const keySchema = z
  .string()
  .trim()
  .min(16, "That doesn't look like a Garmin API key.")
  .max(512, "That doesn't look like a Garmin API key.")
  .regex(/^\S+$/, "The key can't contain spaces.");

const activities = (n: number) => `${n} ${n === 1 ? "activity" : "activities"}`;

function describe(e: unknown): string {
  if (e instanceof GarminError) return e.message;
  const err = e as { message?: string; code?: string };
  console.error("garmin action failed", { code: err?.code, message: err?.message });
  if (process.env.NODE_ENV !== "production") return `Something went wrong: ${err?.message ?? "unknown error"}${err?.code ? ` [${err.code}]` : ""}`;
  return "Something went wrong talking to Garmin. Try again.";
}

/** Settings > Garmin: validate the person's own Personal API key, store it encrypted, then import recent activities. */
export async function connectGarmin(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user } = await requireUser();

  const key = keySchema.safeParse(fd.get("api_key"));
  if (!key.success) return { error: "Check the highlighted fields.", fieldErrors: { api_key: key.error.issues[0].message } };
  if (fd.get("consent") !== "yes") {
    return { error: "Check the highlighted fields.", fieldErrors: { consent: "Please confirm you agree to share this data." } };
  }

  try {
    await getAccessToken(key.data); // proves the key works before anything is stored
    const admin = createAdminClient();
    const { error } = await admin.from("integrations").upsert({
      user_id: user.id,
      provider: "garmin",
      status: "connected",
      scopes: ["activities", "health"],
      consented_at: new Date().toISOString(),
      encrypted_credentials: encryptSecret(key.data),
    }, { onConflict: "user_id,provider" });
    if (error) throw error;

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    try {
      const { added } = await syncGarminForUser(admin, user.id, 56);
      return { message: `Garmin connected. Imported ${activities(added)}.` };
    } catch (e) {
      return { message: `Garmin connected, but the first import failed: ${describe(e)} Use “Sync now” to retry.` };
    }
  } catch (e) {
    return { error: describe(e) };
  }
}

/** Settings > Garmin: pull the latest activities. */
export async function syncGarmin(): Promise<ActionState> {
  const { user } = await requireUser();
  try {
    const { added } = await syncGarminForUser(createAdminClient(), user.id, 28);
    revalidatePath("/settings");
    revalidatePath("/activities");
    revalidatePath("/dashboard");
    return { message: added === 0 ? "Already up to date." : `Imported ${activities(added)}.` };
  } catch (e) {
    revalidatePath("/settings");
    return { error: describe(e) };
  }
}

/** Settings > Garmin: forget the key. Activities already imported stay; delete them on the Activities page if you want. */
export async function disconnectGarmin(): Promise<ActionState> {
  const { user } = await requireUser();
  const { error } = await createAdminClient().from("integrations").update({
    status: "disconnected",
    encrypted_credentials: null,
    consented_at: null,
    last_synced_at: null,
    scopes: [],
  }).eq("user_id", user.id).eq("provider", "garmin");
  if (error) {
    console.error("disconnectGarmin failed", error.code);
    return { error: "We couldn't disconnect Garmin. Try again." };
  }
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { message: "Garmin disconnected and your key was deleted." };
}
