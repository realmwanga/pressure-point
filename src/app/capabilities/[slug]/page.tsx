import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Arrow } from "@/components/Icons";
import { ProcessGlyph } from "@/components/ProcessGlyph";
import { capabilities, getCapability } from "@/lib/capabilities";
import { site, serviceArea } from "@/lib/site";

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return capabilities.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const c = getCapability((await params).slug);
  if (!c) return {};
  return {
    title: c.seoTitle,
    description: c.metaDescription,
    alternates: { canonical: `/capabilities/${c.slug}` },
    openGraph: { title: `${c.seoTitle} | JP Fehr`, description: c.metaDescription, images: ["/og.png"] },
  };
}

export default async function CapabilityPage({ params }: Params) {
  const c = getCapability((await params).slug);
  if (!c) notFound();
  const i = capabilities.indexOf(c);
  const prev = capabilities[(i - 1 + capabilities.length) % capabilities.length];
  const next = capabilities[(i + 1) % capabilities.length];

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: c.title,
        serviceType: c.title,
        description: c.metaDescription,
        url: `${site.url}/capabilities/${c.slug}`,
        provider: { "@id": `${site.url}/#org` },
        areaServed: [{ "@type": "AdministrativeArea", name: "Southern Ontario" }, ...serviceArea.map((n) => ({ "@type": "City", name: `${n}, Ontario` }))],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: "Capabilities", item: `${site.url}/capabilities` },
          { "@type": "ListItem", position: 3, name: c.title, item: `${site.url}/capabilities/${c.slug}` },
        ],
      },
    ],
  };

  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span>/</span><Link href="/capabilities">Capabilities</Link><span>/</span><span>{c.title}</span>
          </nav>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 28 }}>
            <ProcessGlyph slug={c.slug} size={56} />
            <span className="label"><b>{c.code}</b> {site.region}</span>
          </div>
          <h1 className="h1">{c.seoTitle}</h1>
          <p className="lead">{c.short}</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap capd">
          <div className="stack-lg">
            <div className="prose lead" style={{ maxWidth: "none" }}>
              {c.intro.map((p) => <p key={p}>{p}</p>)}
            </div>
            <div>
              <p className="label label--rule" style={{ marginBottom: 16 }}>Typical work</p>
              <ul className="bullets">{c.typical.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <div className="stack-sm">
              <p className="label label--rule">Good to know</p>
              {c.notes.map((n) => <p className="note" key={n}>{n}</p>)}
            </div>
          </div>
          <aside>
            <div className="spec-card">
              <div>
                <p className="label">What to send</p>
                <ul>{c.send.map((s) => <li key={s}>{s}</li>)}</ul>
              </div>
              <div>
                <p className="label">Common materials</p>
                <ul>{c.materials.map((m) => <li key={m}>{m}</li>)}</ul>
              </div>
              <div>
                <Link href={`/rfq?process=${c.slug}`} className="btn btn--accent" style={{ width: "100%" }}>
                  Quote {c.title.toLowerCase()} <Arrow />
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section className="section section--tight">
        <div className="wrap">
          <nav className="cap-nav" aria-label="More capabilities">
            <Link href={`/capabilities/${prev.slug}`}><span className="label">← Previous</span><span className="h3">{prev.title}</span></Link>
            <Link href={`/capabilities/${next.slug}`}><span className="label" style={{ justifyContent: "flex-end" }}>Next →</span><span className="h3">{next.title}</span></Link>
          </nav>
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </>
  );
}
