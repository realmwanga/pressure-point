import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { site } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="portal">
      <header className="portal__bar">
        <Link href="/" aria-label={`${site.name} home`} style={{ textDecoration: "none" }}><Logo /></Link>
        <a className="mono" href={`mailto:${site.email}`}>{site.email}</a>
      </header>
      <main className="portal__main">{children}</main>
      <footer className="portal__foot">
        <span>{site.name} · Laser cutting, {site.region}</span>
        <span>This page is private to you. Please don’t share the link.</span>
      </footer>
    </div>
  );
}
