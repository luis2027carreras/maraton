import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { ProfileForm, type ProfileRow } from "@/components/profile-form";

export const metadata: Metadata = { title: "Set up your plan" };

export default async function OnboardingPage() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (
    <div className="stack">
      <div>
        <h1>Set up your plan</h1>
        <p className="muted">Tell us your goal and what you have to work with. You can change any of this later in Settings.</p>
      </div>
      <div className="panel">
        <ProfileForm profile={data as ProfileRow} submitLabel="Save and continue" />
      </div>
    </div>
  );
}
