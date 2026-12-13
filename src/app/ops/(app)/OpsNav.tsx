"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function OpsNav({ showOutbox }: { showOutbox: boolean }) {
  const p = usePathname();
  const items = [
    { href: "/ops", label: "Pipeline", on: p === "/ops" || p.startsWith("/ops/jobs") },
    { href: "/ops/shops", label: "Shops", on: p.startsWith("/ops/shops") },
    { href: "/ops/outreach", label: "Outreach", on: p.startsWith("/ops/outreach") },
    { href: "/ops/find", label: "FIND", on: p.startsWith("/ops/find") },
    { href: "/ops/activity", label: "Activity", on: p.startsWith("/ops/activity") },
    { href: "/ops/settings", label: "Pricing", on: p.startsWith("/ops/settings") },
    ...(showOutbox ? [{ href: "/ops/outbox", label: "Outbox", on: p.startsWith("/ops/outbox") }] : []),
  ];
  return (
    <nav className="ops__nav">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.on ? "page" : undefined}>{i.label}</Link>
      ))}
    </nav>
  );
}
