import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/Icons";
import { AreaList } from "@/components/Sections";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: `Pressure Point Procurement connects manufacturers with skilled laser cutting shops in ${site.shopRegion}, acting as one accountable supplier from quote to delivery.`,
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>About</span></nav>
          <h1 className="h1">Good shops. Too busy to sell.</h1>
          <p className="lead">
            Pressure Point exists because of a mismatch we kept seeing in Canadian manufacturing.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§01</b> The mismatch</p>
          </div>
          <div className="prose lead" style={{ maxWidth: "none" }}>
            <p>
              On one side are skilled job shops with good lasers and open hours on the schedule. They&rsquo;re run by people who would rather be making parts than
              writing quotes for strangers, so most of them have no sales team at all.
            </p>
            <p>
              On the other side are engineers and buyers with a drawing that needs making. They spend days calling
              around, chasing quotes, and then coordinating three suppliers for one part.
            </p>
            <p>
              Pressure Point Procurement sits in the middle. We bring the work to the shops, and we give buyers one supplier who takes
              responsibility for the whole job, from the first drawing review to the delivered part.
            </p>
            <p>
              We&rsquo;re starting with laser cutting, the process almost every fabricated part begins with, and doing it
              properly before we add anything else.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split">
          <div>
            <p className="label label--rule"><b>§02</b> How we&rsquo;re different</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Not a marketplace. A supplier.</h2>
          </div>
          <div className="values" style={{ gridTemplateColumns: "1fr" }}>
            {[
              ["We take the order, not a listing fee.", "Online marketplaces pass your drawing to whoever bids lowest and step back. We issue the PO, own the schedule and answer for the result."],
              ["We know the shops.", "Every shop we place work with is vetted for the kind of work we send it. Matching is done by people, not an algorithm."],
              ["Local by design.", `Every shop we use is in ${site.shopRegion}, and we know them by name. Real conversations, and parts that don't sit in a container overseas.`],
            ].map(([t, b], i) => (
              <div className="value" key={t} style={{ paddingLeft: 0, borderLeft: 0 }}>
                <span className="value__n">0{i + 1}</span>
                <div><h3 className="h3">{t}</h3><p>{b}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <p className="label label--rule" style={{ marginBottom: 24 }}><b>§03</b> Where we work</p>
          <AreaList />
          <div className="btn-row" style={{ marginTop: 48 }}>
            <Link href="/rfq" className="btn btn--accent">Request a quote <Arrow /></Link>
            <Link href="/partners" className="btn btn--ghost">Become a shop partner</Link>
          </div>
        </div>
      </section>
    </>
  );
}
