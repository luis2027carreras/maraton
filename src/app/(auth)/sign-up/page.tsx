import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <main id="main" className="narrow">
      <h1>Create your account</h1>
      <div className="panel">
        <ActionForm action={signUp} submitLabel="Create account" pendingLabel="Creating account…"
          labels={{ email: "Email", password: "Password" }}>
          <Field label="Email" name="email">
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
          </Field>
          <Field label="Password" name="password" hint="At least 10 characters.">
            <input id="password" name="password" type="password" autoComplete="new-password" required
              minLength={10} maxLength={128} aria-describedby="password-hint" />
          </Field>
        </ActionForm>
      </div>
      <p className="muted">Already registered? <Link href="/sign-in">Sign in</Link></p>
    </main>
  );
}
