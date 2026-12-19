import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { ProfileForm, type ProfileRow } from "@/components/profile-form";
import { Field } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { deleteAccount } from "../profile-actions";
import { connectGarmin, disconnectGarmin, syncGarmin } from "../garmin-actions";

export const metadata: Metadata = { title: "Settings" };

const GARMIN_KEY_PAGE = "https://connect.garmin.com/app/settings/personalApiToken";

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: garmin }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("integrations").select("status,last_synced_at").eq("provider", "garmin").maybeSingle(),
  ]);

  const status = garmin?.status;
  const connected = status === "connected";
  const needsAttention = status === "error";
  const lastSynced = garmin?.last_synced_at
    ? new Intl.DateTimeFormat("en-US", { timeZone: profile?.timezone ?? "UTC", dateStyle: "medium", timeStyle: "short" })
        .format(new Date(garmin.last_synced_at))
    : null;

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
          <span className="tag">{connected ? "Connected" : needsAttention ? "Needs attention" : "Not connected"}</span>
        </div>

        {connected || needsAttention ? (
          <>
            {needsAttention && (
              <p className="notice error" role="alert">
                Garmin rejected your key. It may have expired or been deleted. Disconnect and connect again with a new key.
              </p>
            )}
            {lastSynced && <p className="small muted">Last synced {lastSynced}.</p>}
            <p className="small muted">
              Your recent Garmin activities, plus resting heart rate and HRV when Garmin provides them, are included when the AI builds your plan.
            </p>
            {connected && (
              <ActionForm action={syncGarmin} submitLabel="Sync now" pendingLabel="Syncing…"><></></ActionForm>
            )}
            <ActionForm action={disconnectGarmin} submitLabel="Disconnect Garmin" pendingLabel="Disconnecting…" danger><></></ActionForm>
          </>
        ) : (
          <>
            <p className="small muted">
              Connect your own Garmin account so your plans are based on what you actually do. In Garmin Connect on the web, open{" "}
              <a href={GARMIN_KEY_PAGE} target="_blank" rel="noopener noreferrer">Settings &rarr; Personal API</a>,
              create a key, and paste it below. The key is shown only once, and you can delete it in Garmin Connect at any time.
            </p>
            <ActionForm action={connectGarmin} submitLabel="Connect Garmin" pendingLabel="Connecting…"
              labels={{ api_key: "API key", consent: "Consent" }}>
              <Field label="Garmin Personal API key" name="api_key">
                <input id="api_key" name="api_key" type="password" autoComplete="off" spellCheck={false} required />
              </Field>
              <label className="choice">
                <input type="checkbox" name="consent" value="yes" required />
                <span>
                  I agree that my Garmin activities and health metrics are imported and sent to the AI service that builds my plan.
                  This is for my own personal use.
                </span>
              </label>
            </ActionForm>
          </>
        )}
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
