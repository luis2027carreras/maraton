import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main id="main" className="narrow">
      <h1>Sign in</h1>
      {error === "link" && (
        <div className="notice error" role="alert">
          That link is invalid or has expired. Sign in, or request a new password reset link.
        </div>
      )}
      <div className="panel">
        <ActionForm action={signIn} submitLabel="Sign in" pendingLabel="Signing in…">
          <Field label="Email" name="email">
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
          </Field>
          <Field label="Password" name="password">
            <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
          </Field>
        </ActionForm>
      </div>
      <p className="small"><Link href="/reset-password">Forgot your password?</Link></p>
      <p className="muted">New here? <Link href="/sign-up">Create an account</Link></p>
    </main>
  );
}
