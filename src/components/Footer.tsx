import Link from "next/link";
import { site, serviceArea } from "@/lib/site";
import { Logo } from "./Logo";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="ftr dark">
      <div className="wrap">
        <div className="ftr__top">
          <div className="ftr__cta">
            <p className="label label--rule">Start here</p>
            <p className="h2">Got a part to make? Send it over.</p>
            <div className="btn-row" style={{ marginTop: 28 }}>
              <Link href="/rfq" className="btn btn--accent">Get a quote</Link>
              <a href={`mailto:${site.email}`} className="btn btn--ghost">{site.email}</a>
            </div>
          </div>
          <div className="ftr__cols">
            <div>
              <p className="label">Laser cutting</p>
              <ul>
                <li><Link href="/laser-cutting">Service overview</Link></li>
                <li><Link href="/laser-cutting#materials">Materials &amp; thickness</Link></li>
                <li><Link href="/laser-cutting#files">Preparing your file</Link></li>
                <li><Link href="/rfq">Get a quote</Link></li>
              </ul>
            </div>
            <div>
              <p className="label">Company</p>
              <ul>
                <li><Link href="/how-it-works">How it works</Link></li>
                <li><Link href="/partners">Become a shop partner</Link></li>
                <li><Link href="/about">About</Link></li>
                <li><Link href="/privacy">Privacy &amp; confidentiality</Link></li>
              </ul>
            </div>
            <div>
              <p className="label">Contact</p>
              <ul>
                <li><a href={`mailto:${site.email}`}>{site.email}</a></li>
                {site.phone && <li><a href={`tel:${site.phone.replace(/\s/g, "")}`}>{site.phone}</a></li>}
                <li className="muted">{site.locality ? `${site.locality}, ` : ""}Shipping across Canada</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="ftr__area">
          <p className="label">Laser cutting for customers across Canada · Partner shops in {site.shopRegion}</p>
          <p className="ftr__cities">{serviceArea.join(" · ")}</p>
        </div>
        <div className="ftr__base">
          <Logo tone="dark" size="lg" />
          <p className="mono muted">© {year} {site.legalName}</p>
        </div>
      </div>
    </footer>
  );
}
