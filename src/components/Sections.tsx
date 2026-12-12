import Link from "next/link";
import { faqs } from "@/lib/faq";
import { site, serviceArea, fileTypes } from "@/lib/site";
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

const ops = [
  {
    op: "10",
    title: "Upload your DXF",
    body: "Drop in your flat patterns and tell us material, thickness, quantity and date. We read each DXF on the spot: size, cut length and pierce count.",
    who: "You",
    out: "Checked files + requirements",
  },
  {
    op: "20",
    title: "We match and quote",
    body: `We price the job with the shop that has the right laser, material and capacity, and send you one firm quote to review online. Promised in ${site.quoteTurnaround}.`,
    who: "Pressure Point",
    out: "One quote, accept online",
  },
  {
    op: "30",
    title: "Accept, one PO",
    body: "Accept the quote with your PO number in a click. We place the work and book it into the shop's schedule.",
    who: "You → Pressure Point",
    out: "Order confirmation",
  },
  {
    op: "40",
    title: "Cut, tracked, delivered",
    body: "Your tracking page updates as parts are cut, readied and shipped. One invoice at the end.",
    who: "Pressure Point",
    out: "Parts, paperwork, one invoice",
  },
];

export function Routing() {
  return (
    <div className="routing" role="table" aria-label="How a job moves through Pressure Point">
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
    { k: "A36", v: "mild steel" },
    { k: "304 / 316", v: "stainless" },
    { k: "5052 / 6061", v: "aluminum" },
    { k: "QTY", v: "1 to production" },
    { k: "NDA", v: "on request" },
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
        <Link href="/rfq" className="btn" style={{ ["--b" as string]: "var(--ink)" }}>
          Start an RFQ <Arrow />
        </Link>
      </div>
    </section>
  );
}
