"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { Arrow } from "./Icons";

const nav = [
  { href: "/laser-cutting", label: "Laser cutting" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/partners", label: "For shops" },
  { href: "/about", label: "About" },
];

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className={`hdr${scrolled ? " hdr--scrolled" : ""}${open ? " hdr--open" : ""}`}>
      <div className="wrap hdr__bar">
        <Link href="/" className="hdr__brand" aria-label="Pressure Point Procurement home">
          <Logo />
        </Link>
        <nav className="hdr__nav" aria-label="Primary">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="hdr__link"
              aria-current={pathname.startsWith(n.href) ? "page" : undefined}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/rfq" className="btn btn--accent hdr__cta">
          Get a quote <Arrow />
        </Link>
        <button
          className="hdr__toggle"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          <span aria-hidden="true" className="hdr__burger" />
        </button>
      </div>
      <div id="mobile-nav" className="hdr__sheet" hidden={!open}>
        <nav className="wrap" aria-label="Mobile">
          {nav.map((n, i) => (
            <Link key={n.href} href={n.href} className="hdr__mlink">
              <span className="mono muted">0{i + 1}</span>
              {n.label}
            </Link>
          ))}
          <Link href="/rfq" className="btn btn--accent" style={{ marginTop: 24, width: "100%" }}>
            Request a quote <Arrow />
          </Link>
        </nav>
      </div>
    </header>
  );
}
