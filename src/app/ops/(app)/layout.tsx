import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/Logo";
import { displayName, requireOps } from "@/lib/auth";
import { mailMode } from "@/lib/mail";
import { logoutAction } from "../actions";
import { OpsNav } from "./OpsNav";

export const metadata: Metadata = { title: { default: "Ops", template: "%s · Ops" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireOps();
  return (
    <div className="ops">
      <header className="ops__bar">
        <Link href="/ops" className="ops__brand">
          <Mark size={26} color="var(--cream)" />
          <span>PRESSURE<b>POINT</b></span>
          <i>OPS</i>
        </Link>
        <OpsNav showOutbox={mailMode() === "log"} />
        <div className="ops__user">
          <Link href="/" className="ops__site" target="_blank">Website ↗</Link>
          <span className="ops__who">{displayName(user)}</span>
          <form action={logoutAction}><button className="ops__out">Sign out</button></form>
        </div>
      </header>
      <div className="ops__main">{children}</div>
    </div>
  );
}
