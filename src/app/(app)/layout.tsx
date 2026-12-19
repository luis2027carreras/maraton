import Link from "next/link";
import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth";
import { signOut } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <header className="topbar">
        <div className="inner">
          <Link className="brand" href="/dashboard">FitPlan</Link>
          <Nav />
          <form action={signOut}><button className="btn link" type="submit" style={{ color: "#fff" }}>Sign out</button></form>
        </div>
      </header>
      <main id="main" className="shell">{children}</main>
    </>
  );
}
