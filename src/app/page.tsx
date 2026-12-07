import Link from "next/link";
import { HeroDrawing } from "@/components/HeroDrawing";
import { Arrow } from "@/components/Icons";
import { AreaList, CapsGrid, Faq, Routing, SecHead, Ticker } from "@/components/Sections";
import { site } from "@/lib/site";

const values = [
  {
    t: "One quote. One PO.",
    b: "Cut, machined, welded and painted parts are quoted, ordered and invoiced as one job. No juggling a laser shop, a machinist and a painter yourself.",
  },
  {
    t: "Matched, not auctioned.",
    b: "Your drawings are not blasted to a marketplace. Each job goes to shops we know, chosen for the equipment, certifications and capacity it actually needs.",
  },
  {
    t: "Accountable for the order.",
    b: "We are your supplier of record. We schedule the work, chase it, keep you updated and stand behind the order until it is delivered.",
  },
  {
    t: "Confidential by default.",
    b: "Files are stored privately and only go to the shops quoting your job. Need an NDA before you share? Tick the box and we'll sort it first.",
  },
];

const buyers = [
  ["OEMs & equipment builders", "Overflow capacity and parts your usual suppliers won't quote."],
  ["Maintenance & plant engineering", "Replacement parts, guards, fixtures and one-off repairs, fast."],
  ["Agricultural & specialty equipment", "Low-volume, high-mix fabrication that big suppliers pass on."],
  ["Product developers", "Prototypes now, with a path to production with the same supplier."],
];

export default function Home() {
  return (
    <>
      <section className="hero grid-paper">
        <div className="wrap hero__grid">
          <div>
            <div className="hero__kicker">
              <span className="label"><b>●</b> Now quoting</span>
              <span className="label">{site.region}, Canada</span>
            </div>
            <h1 className="h-display hero__title">
              Send the drawing. <span className="accent">We&rsquo;ll get it built.</span>
            </h1>
            <p className="lead hero__lead">
              JP Fehr sources machining, laser cutting, forming, welding, finishing and complete equipment
              builds from vetted shops across {site.region}. You get one quote, one purchase order and one
              accountable contact, from drawing to delivery.
            </p>
            <div className="btn-row hero__actions">
              <Link href="/rfq" className="btn btn--accent">Request a quote <Arrow /></Link>
              <Link href="/how-it-works" className="btn btn--ghost">How it works</Link>
            </div>
          </div>
          <div className="hero__art">
            <HeroDrawing />
          </div>
        </div>
        <div className="wrap">
          <dl className="hero__meta">
            <div><dt>Quote target</dt><dd>{site.quoteTurnaround}</dd></div>
            <div><dt>Quantities</dt><dd>One-offs to production</dd></div>
            <div><dt>Files</dt><dd>STEP · DXF · SLDPRT · PDF</dd></div>
            <div><dt>Your contact</dt><dd>One, start to finish</dd></div>
          </dl>
        </div>
      </section>

      <Ticker />

      <section className="section">
        <div className="wrap">
          <SecHead
            n="01"
            label="Why JP Fehr"
            title={<>One name on your vendor list. The right shop on every job.</>}
            lead={
              <>
                {site.region} is full of excellent job shops, and most of them are too busy running machines to
                chase new work. Finding the right one for each part costs buyers days of calls and quotes.
                We do that legwork, then own the job.
              </>
            }
          />
          <div className="values">
            {values.map((v, i) => (
              <div className="value" key={v.t}>
                <span className="value__n">0{i + 1}</span>
                <div>
                  <h3 className="h3">{v.t}</h3>
                  <p>{v.b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SecHead
            n="02"
            label="Capabilities"
            title="From a single laser-cut bracket to a finished machine."
            lead="Most jobs cross more than one process. Send the whole package and we'll quote the full routing."
          />
          <CapsGrid />
        </div>
      </section>

      <section className="section dark">
        <div className="wrap">
          <SecHead
            n="03"
            label="How it works"
            title="Four operations. You handle two of them."
            lead="A job moves through JP Fehr like a part moves through a shop: a clear routing, an owner for every step, and nothing left in limbo."
          />
          <Routing />
          <div style={{ marginTop: 32 }}>
            <Link href="/how-it-works" className="link-arrow" style={{ color: "#f1efe9" }}>
              The full process and what to send <Arrow />
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§04</b> Who we work with</p>
            <h2 className="h2" style={{ marginTop: 18 }}>For buyers who&rsquo;d rather not run a supply chain for every bracket.</h2>
          </div>
          <dl className="dl-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            {buyers.map(([t, b]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SecHead
            n="05"
            label="Service area"
            title={<>Made in {site.region}.</>}
            lead={
              <>
                We source from shops along the 401 and QEW manufacturing corridors, from London and Woodstock through
                Waterloo Region and Guelph to Hamilton, the GTA and Niagara. Short supply lines, local
                accountability, and parts that don&rsquo;t sit in a container.
              </>
            }
          />
          <AreaList />
        </div>
      </section>

      <section className="section dark">
        <div className="wrap band">
          <div>
            <p className="label label--rule">For shops</p>
            <p className="h2" style={{ marginTop: 18, maxWidth: "15em" }}>
              Run a good shop? We bring the work, you make the parts.
            </p>
            <p className="lead" style={{ marginTop: 20 }}>
              We look for capable Ontario shops with open capacity and no time to sell. You get clean drawings,
              clear specs, and we handle the customer.
            </p>
          </div>
          <Link href="/shops" className="btn btn--ghost">Become a shop partner <Arrow /></Link>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§06</b> Questions</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Straight answers.</h2>
            <p className="muted" style={{ marginTop: 20, maxWidth: "24em" }}>
              Something else? Email <a href={`mailto:${site.email}`}>{site.email}</a>.
            </p>
          </div>
          <Faq />
        </div>
      </section>
    </>
  );
}
