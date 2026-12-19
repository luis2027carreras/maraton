import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { updatePassword } from "../actions";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function UpdatePasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?error=link");
  return (
    <main id="main" className="narrow">
      <h1>Choose a new password</h1>
      <div className="panel">
        <ActionForm action={updatePassword} submitLabel="Update password" pendingLabel="Updating…"
          labels={{ password: "Password" }}>
          <Field label="New password" name="password" hint="At least 10 characters.">
            <input id="password" name="password" type="password" autoComplete="new-password" required
              minLength={10} maxLength={128} aria-describedby="password-hint" />
          </Field>
        </ActionForm>
      </div>
    </main>
  );
}
