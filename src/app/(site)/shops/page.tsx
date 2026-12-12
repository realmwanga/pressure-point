import type { Metadata } from "next";
import Link from "next/link";
import { ShopForm } from "@/components/ShopForm";
import { uploadMode } from "@/lib/files";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "For Shops: Become a Manufacturing Partner",
  description: `Laser cutting shops in ${site.region}: get qualified work without a sales team. Apply to join the Pressure Point network.`,
  alternates: { canonical: "/shops" },
};

const deal = [
  ["Work that fits.", "We send you jobs matched to your equipment, materials and the volumes you want, not everything that comes in."],
  ["Clean packages.", "Checked DXFs, material, thickness, quantities and dates are sorted before a job reaches you. Questions go through one person."],
  ["Quote in two minutes.", "Each request comes with a private job page: files, part previews and a quote form. No logins, no portals to learn."],
  ["Your call, every time.", "You quote each job to us at your price and can turn any job down."],
];

export const dynamic = "force-dynamic";

export default function Shops() {
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>For shops</span></nav>
          <h1 className="h1">Fill your schedule without hiring sales.</h1>
          <p className="lead">
            Pressure Point brings qualified laser cutting work to independent shops across {site.region}. You run the
            machines. We find the customers and handle them.
          </p>
          <div className="btn-row" style={{ marginTop: 32 }}>
            <a href="#apply" className="btn btn--accent">Apply as a shop partner</a>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="values">
            {deal.map(([t, b], i) => (
              <div className="value" key={t}>
                <span className="value__n">0{i + 1}</span>
                <div><h3 className="h3">{t}</h3><p>{b}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="apply" style={{ scrollMarginTop: 80 }}>
        <div className="wrap rfq">
          <aside className="rfq__side">
            <p className="label label--rule"><b>APP</b> Shop application</p>
            <h2 className="h2" style={{ marginTop: 18 }}>Tell us what you do best.</h2>
            <p className="muted" style={{ marginTop: 16 }}>
              About five minutes. The more specific you are about equipment and capacity, the better the work we can
              send you.
            </p>
          </aside>
          <ShopForm mode={uploadMode()} />
        </div>
      </section>
    </>
  );
}
