import { readFileSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { AskFindButton } from "@/components/FindWidget";
import { HeroDrawing } from "@/components/HeroDrawing";
import { Arrow } from "@/components/Icons";
import { PartPreview } from "@/components/PartPreview";
import { AreaList, Faq, Routing, SecHead, Ticker } from "@/components/Sections";
import { analyzeDxf } from "@/lib/dxf";
import { materialsTable } from "@/lib/laser";
import { site } from "@/lib/site";

const values = [
  {
    t: "One quote. One PO.",
    b: "Every part on your request is priced, ordered and invoiced as one job, whether it lands at one shop or two.",
  },
  {
    t: "Matched, not auctioned.",
    b: "Your files aren't blasted to a marketplace. Each job goes to a shop we know, chosen for the laser, material on hand and room in the schedule.",
  },
  {
    t: "Tracked from cut to dock.",
    b: "Every request gets a private tracking page and an email at each step: quoted, ordered, cutting, ready, shipped, delivered.",
  },
  {
    t: "Confidential by default.",
    b: "Files are stored privately and only reach the shop quoting your job. Need an NDA first? Tick the box and we'll sort it before anything else.",
  },
];

export default function Home() {
  const sample = analyzeDxf(readFileSync(path.join(process.cwd(), "scripts/fixtures/sample-plate.dxf"), "utf8"));
  return (
    <>
      <section className="hero grid-paper">
        <div className="wrap hero__grid">
          <div>
            <div className="hero__kicker">
              <span className="label"><b>●</b> Now quoting laser cutting</span>
              <span className="label">{site.region}, Canada</span>
            </div>
            <h1 className="h-display hero__title">
              Upload the DXF. <span className="accent">We&rsquo;ll get it cut.</span>
            </h1>
            <p className="lead hero__lead">
              Pressure Point sources laser-cut steel, stainless and aluminum parts from vetted shops across {site.region}.
              One firm quote, one purchase order, and a tracking link from the first cut to your dock.
            </p>
            <div className="btn-row hero__actions">
              <Link href="/rfq" className="btn btn--accent">Get a laser cutting quote <Arrow /></Link>
              <AskFindButton>No DXF? Ask FIND</AskFindButton>
            </div>
          </div>
          <div className="hero__art">
            <HeroDrawing />
          </div>
        </div>
        <div className="wrap">
          <dl className="hero__meta">
            <div><dt>Quote target</dt><dd>{site.quoteTurnaround}</dd></div>
            <div><dt>Materials</dt><dd>Steel · Stainless · Aluminum</dd></div>
            <div><dt>Quantities</dt><dd>One-offs to production</dd></div>
            <div><dt>Your order</dt><dd>Tracked at every step</dd></div>
          </dl>
        </div>
      </section>

      <Ticker />

      <section className="section">
        <div className="wrap">
          <SecHead
            n="01"
            label="Why Pressure Point"
            title="The right laser for every job, without the phone calls."
            lead={
              <>
                {site.region} has excellent laser cutting shops, and most are too busy cutting to chase new work. Finding
                the one with the right machine, material and opening this week costs buyers days of calls. We do that
                legwork, then own the order.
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
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§02</b> Instant file check</p>
            <h2 className="h2" style={{ marginTop: 18 }}>We read your DXF before you hit send.</h2>
            <p className="lead" style={{ marginTop: 20 }}>
              Drop a DXF on the quote form and you&rsquo;ll see the part drawn back to you with its overall size, cut length
              and pierce count. Wrong units, stray lines and open contours get caught in seconds, not after a shop has
              priced the wrong thing.
            </p>
            <div style={{ marginTop: 32 }}>
              <Link href="/rfq" className="link-arrow">Try it with your file <Arrow /></Link>
            </div>
          </div>
          <div className="demo-card reg-marks">
            <div className="demo-card__head">
              <span className="mono">PLATE-120.dxf</span>
              <span className="mono accent">● Checked</span>
            </div>
            <PartPreview dxf={sample} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SecHead
            n="03"
            label="What we cut"
            title="Sheet and plate, cut clean and on time."
            lead="Typical materials and gauges we quote. Thicker plate, other grades or tight-tolerance work? Ask on the request."
          />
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
          <div style={{ marginTop: 32 }}>
            <Link href="/laser-cutting" className="link-arrow">Laser cutting in detail <Arrow /></Link>
          </div>
        </div>
      </section>

      <section className="section dark">
        <div className="wrap">
          <SecHead
            n="04"
            label="How it works"
            title="Four operations. You handle two of them."
            lead="A job moves through Pressure Point like a part moves through a shop: a clear routing, an owner for every step, and nothing left in limbo."
          />
          <Routing />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <SecHead
            n="05"
            label="Service area"
            title={<>Cut in {site.region}.</>}
            lead={
              <>
                We work with laser shops along the 401 and QEW corridors, from London and Woodstock through Waterloo Region
                and Guelph to Hamilton, the GTA and Niagara. Short supply lines and parts that don&rsquo;t sit in a container.
              </>
            }
          />
          <AreaList />
        </div>
      </section>

      <section className="section dark">
        <div className="wrap band">
          <div>
            <p className="label label--rule">For laser shops</p>
            <p className="h2" style={{ marginTop: 18, maxWidth: "15em" }}>Run a good laser? We bring the work, you cut the parts.</p>
            <p className="lead" style={{ marginTop: 20 }}>
              We look for capable Ontario shops with open laser hours and no time to sell. Clean DXFs, clear specs, and
              we handle the customer.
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
