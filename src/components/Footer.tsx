import Link from "next/link";
import { capabilities } from "@/lib/capabilities";
import { site, serviceArea } from "@/lib/site";
import { Mark } from "./Logo";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="ftr dark">
      <div className="wrap">
        <div className="ftr__top">
          <div className="ftr__cta">
            <p className="label label--rule">Start here</p>
            <p className="h2">Have a drawing on your desk? Send it over.</p>
            <div className="btn-row" style={{ marginTop: 28 }}>
              <Link href="/rfq" className="btn btn--accent">Request a quote</Link>
              <a href={`mailto:${site.email}`} className="btn btn--ghost">{site.email}</a>
            </div>
          </div>
          <div className="ftr__cols">
            <div>
              <p className="label">Capabilities</p>
              <ul>
                {capabilities.map((c) => (
                  <li key={c.slug}><Link href={`/capabilities/${c.slug}`}>{c.title}</Link></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="label">Company</p>
              <ul>
                <li><Link href="/how-it-works">How it works</Link></li>
                <li><Link href="/shops">Become a shop partner</Link></li>
                <li><Link href="/about">About</Link></li>
                <li><Link href="/rfq">Request a quote</Link></li>
                <li><Link href="/privacy">Privacy &amp; confidentiality</Link></li>
              </ul>
            </div>
            <div>
              <p className="label">Contact</p>
              <ul>
                <li><a href={`mailto:${site.email}`}>{site.email}</a></li>
                {site.phone && <li><a href={`tel:${site.phone.replace(/\s/g, "")}`}>{site.phone}</a></li>}
                <li className="muted">{site.locality ? `${site.locality}, ` : ""}{site.region}, Canada</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="ftr__area">
          <p className="label">Serving manufacturers across {site.region}</p>
          <p className="ftr__cities">{serviceArea.join(" · ")}</p>
        </div>
        <div className="ftr__base">
          <div className="ftr__word" aria-hidden="true">
            <Mark size={64} /> JP FEHR
          </div>
          <p className="mono muted">© {year} {site.legalName} · Southern Ontario, Canada</p>
        </div>
      </div>
    </footer>
  );
}
