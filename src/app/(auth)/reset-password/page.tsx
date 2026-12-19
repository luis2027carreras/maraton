import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { requestPasswordReset } from "../actions";

export const metadata: Metadata = { title: "Reset your password" };

export default function ResetPasswordPage() {
  return (
    <main id="main" className="narrow">
      <h1>Reset your password</h1>
      <p className="muted">Enter your email and we&rsquo;ll send a link to choose a new password.</p>
      <div className="panel">
        <ActionForm action={requestPasswordReset} submitLabel="Send reset link" pendingLabel="Sending…"
          labels={{ email: "Email" }}>
          <Field label="Email" name="email">
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
          </Field>
        </ActionForm>
      </div>
      <p><Link href="/sign-in">Back to sign in</Link></p>
    </main>
  );
}
