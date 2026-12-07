import Link from "next/link";
import { capabilities } from "@/lib/capabilities";
import { faqs } from "@/lib/faq";
import { site, serviceArea, fileTypes } from "@/lib/site";
import { ProcessGlyph } from "./ProcessGlyph";
import { Arrow } from "./Icons";

export function SecHead({ n, label, title, lead }: { n: string; label: string; title: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <div className="sec-head">
      <div>
        <p className="label label--rule"><b>§{n}</b> {label}</p>
        <h2 className="h2" style={{ marginTop: 18 }}>{title}</h2>
      </div>
      {lead && <p className="lead">{lead}</p>}
    </div>
  );
}

export function CapsGrid() {
  return (
    <div className="caps">
      {capabilities.map((c) => (
        <Link key={c.slug} href={`/capabilities/${c.slug}`} className="cap">
          <div className="cap__top">
            <ProcessGlyph slug={c.slug} />
            <span className="cap__code">{c.code}</span>
          </div>
          <h3 className="h3">{c.title}</h3>
          <p>{c.short}</p>
          <span className="cap__go"><Arrow size={18} /></span>
        </Link>
      ))}
    </div>
  );
}

const ops = [
  {
    op: "10",
    title: "Send your RFQ",
    body: "Upload models and drawings, and tell us quantity, material, finish and when you need it. Ask for an NDA first if you need one.",
    who: "You",
    out: "Files + requirements",
  },
  {
    op: "20",
    title: "We match and quote",
    body: `We review the package, pick the shop or shops with the right equipment, certification and capacity, and send you one firm quote. Target: ${site.quoteTurnaround}.`,
    who: "JP Fehr",
    out: "One quote, all processes",
  },
  {
    op: "30",
    title: "One PO, managed production",
    body: "You issue a single purchase order to JP Fehr. We place the work, schedule each operation and keep you posted as it moves.",
    who: "You → JP Fehr",
    out: "Schedule + progress updates",
  },
  {
    op: "40",
    title: "Delivered",
    body: "Finished parts arrive with the paperwork you asked for and one invoice. Repeat orders get faster from here.",
    who: "JP Fehr",
    out: "Parts, docs, one invoice",
  },
];

export function Routing() {
  return (
    <div className="routing" role="table" aria-label="How a job moves through JP Fehr">
      <div className="routing__head" role="row">
        <div role="columnheader">Op</div>
        <div role="columnheader">Operation</div>
        <div role="columnheader" className="routing__who">Owner</div>
        <div role="columnheader" className="routing__out">Output</div>
      </div>
      {ops.map((o) => (
        <div className="routing__row" role="row" key={o.op}>
          <div role="cell" className="routing__op">{o.op}</div>
          <div role="cell">
            <h3 className="h3">{o.title}</h3>
            <p>{o.body}</p>
          </div>
          <div role="cell" className="routing__who">{o.who}</div>
          <div role="cell" className="routing__out">{o.out}</div>
        </div>
      ))}
    </div>
  );
}

export function Ticker() {
  const items = [
    ...fileTypes.map((f) => ({ k: f.ext, v: f.note })),
    { k: "QTY", v: "1 to production" },
    { k: "NDA", v: "on request" },
    { k: "CWB / ISO", v: "routed to certified shops" },
  ];
  const row = [...items, ...items];
  return (
    <div className="ticker" aria-label="Accepted files and terms">
      <div className="ticker__track">
        {row.map((it, i) => (
          <span key={i} className="ticker__item" aria-hidden={i >= items.length ? true : undefined}>
            <b>{it.k}</b> {it.v}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Faq() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a.join(" ") },
    })),
  };
  return (
    <div className="faq">
      {faqs.map((f, i) => (
        <details key={f.q} open={i === 0}>
          <summary>{f.q}</summary>
          <div>{f.a.map((p) => <p key={p}>{p}</p>)}</div>
        </details>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}

export function AreaList() {
  return (
    <ul className="area">
      {serviceArea.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  );
}

export function QuoteBand({ title = "Have a part that needs making?", body }: { title?: string; body?: string }) {
  return (
    <section className="section section--tight" style={{ background: "var(--accent)", color: "#fff" }}>
      <div className="wrap band">
        <div>
          <p className="label" style={{ color: "rgba(255,255,255,.8)" }}>Request for quote</p>
          <p className="h2" style={{ marginTop: 14, maxWidth: "14em" }}>{title}</p>
          {body && <p style={{ margin: "16px 0 0", maxWidth: "36em", fontSize: 18 }}>{body}</p>}
        </div>
        <Link href="/rfq" className="btn" style={{ ["--b" as string]: "#131518" }}>
          Start an RFQ <Arrow />
        </Link>
      </div>
    </section>
  );
}
