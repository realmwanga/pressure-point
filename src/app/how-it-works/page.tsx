import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/Icons";
import { Faq, Routing, SecHead } from "@/components/Sections";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "How It Works",
  description: `How JP Fehr quotes, places and manages manufacturing work with ${site.region} shops: send an RFQ, get one quote, issue one PO, receive finished parts.`,
  alternates: { canonical: "/how-it-works" },
};

const send = [
  ["3D model", "STEP, IGES or native SolidWorks (SLDPRT / SLDASM). Lets the shop check geometry and plan fixturing."],
  ["2D drawing", "PDF with tolerances, threads, weld symbols and surface finish. The drawing is what parts are inspected against."],
  ["Quantities", "This order, plus any volumes you'd like priced. Repeat or annual quantities change the price."],
  ["Material & finish", "Grade and thickness, plus coating, colour or plating. Note any heat treatment."],
  ["Required date", "When you need parts on your dock, or 'flexible' if you want our best lead time."],
  ["Paperwork", "Certs, inspection reports, CWB or ISO requirements. Ask up front, not at delivery."],
];

const promises = [
  ["You deal with one company.", "Quotes, purchase orders, schedule questions and invoices all come from JP Fehr, whatever the number of shops behind the job."],
  ["We say no early.", "If a job isn't a fit for our network, on price, process or timing, we tell you quickly so you can take it elsewhere."],
  ["Your files stay need-to-know.", "Drawings are stored privately and go only to shops quoting your job. Your contact details aren't passed to shops."],
  ["Changes go through us.", "Revisions, expedites and questions from the shop floor are routed through one contact, so nothing gets lost between companies."],
];

export default function HowItWorks() {
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>How it works</span></nav>
          <h1 className="h1">A routing sheet for your RFQ.</h1>
          <p className="lead">
            Every job follows the same four operations. You send the package and approve the quote. We handle matching,
            scheduling, follow-up and delivery.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap"><Routing /></div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§01</b> What to send</p>
            <h2 className="h2" style={{ marginTop: 18 }}>A complete package gets a fast, firm quote.</h2>
            <p className="lead" style={{ marginTop: 20 }}>
              Missing information is the main reason quotes stall. Not sure about something? Send what you have and
              we&rsquo;ll ask.
            </p>
            <div style={{ marginTop: 32 }}><Link href="/rfq" className="btn btn--accent">Start an RFQ <Arrow /></Link></div>
          </div>
          <ul className="checklist">
            {send.map(([t, d]) => (
              <li key={t}><div><strong>{t}</strong><small>{d}</small></div></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section dark">
        <div className="wrap">
          <SecHead n="02" label="How we work" title="The ground rules." />
          <div className="values">
            {promises.map(([t, b], i) => (
              <div className="value" key={t}>
                <span className="value__n">0{i + 1}</span>
                <div><h3 className="h3">{t}</h3><p style={{ color: "var(--steel-text)" }}>{b}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§03</b> Questions</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Before you send.</h2>
          </div>
          <Faq />
        </div>
      </section>
    </>
  );
}
