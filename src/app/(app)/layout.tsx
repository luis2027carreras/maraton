import Link from "next/link";
import { Nav } from "@/components/nav";
import { UnitToggle } from "@/components/unit-toggle";
import { requireUser } from "@/lib/auth";
import { parseUnits } from "@/lib/units";
import { signOut } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("unit_system").eq("id", user.id).single();
  return (
    <>
      <header className="topbar">
        <div className="inner">
          <Link className="brand" href="/dashboard">FitPlan</Link>
          <Nav />
          <UnitToggle units={parseUnits(profile?.unit_system)} />
          <form action={signOut}><button className="btn link" type="submit" style={{ color: "#fff" }}>Sign out</button></form>
        </div>
      </header>
      <main id="main" className="shell">{children}</main>
    </>
  );
}
