import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Verified user (getUser hits the auth server; never trust getSession on the server). */
export async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return { supabase, user };
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
