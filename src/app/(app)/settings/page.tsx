import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { ProfileForm, type ProfileRow } from "@/components/profile-form";
import { Field } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { deleteAccount } from "../profile-actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: garmin }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("integrations").select("status").eq("provider", "garmin").maybeSingle(),
  ]);

  return (
    <div className="stack">
      <h1>Settings</h1>

      <section className="panel" aria-labelledby="prefs-h">
        <h2 id="prefs-h">Training preferences</h2>
        <ProfileForm profile={profile as ProfileRow} submitLabel="Save preferences" />
      </section>

      <section className="panel" aria-labelledby="conn-h">
        <h2 id="conn-h">Connected services</h2>
        <div className="row between">
          <span>Garmin</span>
          <span className="tag">{garmin?.status === "connected" ? "Connected" : "Not connected"}</span>
        </div>
        <p className="small muted">Garmin sync isn&rsquo;t available yet. For now, add workouts by hand on the Activities page.</p>
      </section>

      <section className="panel" aria-labelledby="del-h">
        <h2 id="del-h">Delete account</h2>
        <p>This permanently deletes your account, preferences, activities and plans. It can&rsquo;t be undone.</p>
        <ActionForm action={deleteAccount} submitLabel="Delete my account" pendingLabel="Deleting…" danger>
          <Field label="Type DELETE to confirm" name="confirm">
            <input id="confirm" name="confirm" type="text" autoComplete="off" required pattern="DELETE" />
          </Field>
        </ActionForm>
      </section>
    </div>
  );
}
