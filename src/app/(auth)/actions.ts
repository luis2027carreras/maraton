"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/auth";
import type { ActionState } from "@/lib/action-state";
import {
  fieldErrors, formToObject, resetRequestSchema, signInSchema, signUpSchema, updatePasswordSchema,
} from "@/lib/validation";

const CHECK = "Check the highlighted fields.";

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: CHECK, fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${siteUrl()}/auth/callback?next=/onboarding` },
  });
  if (error) {
    console.error("signUp failed", error.status, error.code);
    return { error: "We couldn't create your account. Try a different email or a stronger password." };
  }
  if (data.session) redirect("/onboarding"); // email confirmation disabled (local dev)
  // Same message whether or not the email already exists, to avoid account enumeration.
  return { message: "Check your email for a confirmation link to finish creating your account." };
}

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "That email and password don't match an account." };
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}

export async function requestPasswordReset(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = resetRequestSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: CHECK, fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/update-password`,
  });
  if (error) console.error("resetPasswordForEmail failed", error.status, error.code);
  return { message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = updatePasswordSchema.safeParse(formToObject(fd));
  if (!parsed.success) return { error: CHECK, fieldErrors: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "This reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "We couldn't update your password. Try a different one." };
  redirect("/dashboard");
}
