import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/Icons";
import { Faq } from "@/components/Sections";
import { dxfChecklist, materialsTable, typicalWork } from "@/lib/laser";
import { serviceArea, site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Laser Cutting in Southern Ontario: Steel, Stainless & Aluminum",
  description: `Custom laser cutting from vetted ${site.region} shops. Upload a DXF, get one firm quote in ${site.quoteTurnaround}, and track your parts to delivery. Mild steel, stainless and aluminum.`,
  alternates: { canonical: "/laser-cutting" },
};

export default function LaserCutting() {
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: "Laser cutting",
        serviceType: "Sheet metal and plate laser cutting",
        description: metadata.description,
        url: `${site.url}/laser-cutting`,
        provider: { "@id": `${site.url}/#org` },
        areaServed: [{ "@type": "AdministrativeArea", name: "Southern Ontario" }, ...serviceArea.map((n) => ({ "@type": "City", name: `${n}, Ontario` }))],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          { "@type": "ListItem", position: 2, name: "Laser cutting", item: `${site.url}/laser-cutting` },
        ],
      },
    ],
  };

  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Laser cutting</span></nav>
          <h1 className="h1">Laser cutting in {site.region}.</h1>
          <p className="lead">
            Brackets, plates, gussets, panels and blanks in mild steel, stainless and aluminum, cut by shops we know
            and managed by us from DXF to delivery.
          </p>
          <div className="btn-row" style={{ marginTop: 32 }}>
            <Link href="/rfq?process=laser-cutting" className="btn btn--accent">Get a laser cutting quote <Arrow /></Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap capd">
          <div className="stack-lg">
            <div className="prose lead" style={{ maxWidth: "none" }}>
              <p>
                Laser-cut parts are the backbone of most fabrications, and they&rsquo;re usually where lead time slips first. We
                place your parts with a shop that has the right laser, the material on the floor and room in the schedule
                for your date, then keep you posted until they&rsquo;re on your dock.
              </p>
              <p>
                Cut-only, one part or five hundred. You get one quote to accept online, one PO, and one tracking page.
              </p>
            </div>
            <div>
              <p className="label label--rule" style={{ marginBottom: 16 }}>Typical work</p>
              <ul className="bullets">{typicalWork.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          </div>
          <aside>
            <div className="spec-card">
              <div>
                <p className="label">For an accurate quote</p>
                <ul>
                  <li>DXF of each part, 1:1</li>
                  <li>Material and thickness</li>
                  <li>Quantity, plus any future volumes</li>
                  <li>Date you need parts on your dock</li>
                </ul>
              </div>
              <div>
                <p className="label">Quote target</p>
                <p style={{ margin: "8px 0 0", fontWeight: 600, fontSize: 20 }}>{site.quoteTurnaround}</p>
              </div>
              <div>
                <Link href="/rfq?process=laser-cutting" className="btn btn--accent" style={{ width: "100%" }}>Upload your DXF <Arrow /></Link>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <section className="section" id="materials" style={{ scrollMarginTop: 80 }}>
        <div className="wrap">
          <p className="label label--rule"><b>§01</b> Materials &amp; thickness</p>
          <h2 className="h2" style={{ marginTop: 18, marginBottom: 40, maxWidth: "16em" }}>What we quote most.</h2>
          <div className="mtable" role="table" aria-label="Materials we quote">
            <div className="mtable__row mtable__head" role="row">
              <span role="columnheader">Material</span><span role="columnheader">Grades</span><span role="columnheader">Typical thickness</span><span role="columnheader">Good for</span>
            </div>
            {materialsTable.map((r) => (
              <div className="mtable__row" role="row" key={r.m}>
                <span role="cell" className="mtable__m">{r.m}</span>
                <span role="cell">{r.g}</span>
                <span role="cell" className="mono">{r.t}</span>
                <span role="cell" className="muted">{r.n}</span>
              </div>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 20 }}>Need something not listed? Put it on the request. We&rsquo;ll tell you quickly if it&rsquo;s a fit.</p>
        </div>
      </section>

      <section className="section dark" id="files" style={{ scrollMarginTop: 80 }}>
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§02</b> Preparing your DXF</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Five checks that save a re-quote.</h2>
            <p className="lead" style={{ marginTop: 20 }}>Our upload check reads every DXF and shows you size, cut length and pierces, so most of these get caught automatically.</p>
          </div>
          <ul className="checklist">
            {dxfChecklist.map(([t, d]) => (
              <li key={t}><div><strong style={{ color: "#f4f2ec" }}>{t}</strong><small style={{ color: "var(--steel-text)" }}>{d}</small></div></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§03</b> Questions</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Before you upload.</h2>
          </div>
          <Faq />
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </>
  );
}
