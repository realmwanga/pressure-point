import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "For Shops: Become a Manufacturing Partner",
  description: `Laser cutting shops in ${site.region}: get qualified work without a sales team. Apply to join the Pressure Point network.`,
  alternates: { canonical: "/shops" },
};

const deal = [
  ["Jobs by text.", "When a job fits your laser and thickness range, you get a text with a link. Files, quantities and the ship date are on one page. No app, no password."],
  ["One price, whole job.", "Type one number and the days you need. That's your quote. Turn down anything you don't want."],
  ["No invoices.", "We write your invoice for you and pay within 7 days of pickup. We handle the customer, payment and delivery."],
  ["Busy? Pause it.", "One tap on your shop page stops new jobs until you have room again."],
];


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
            <Link href="/join" className="btn btn--accent">Sign up your shop</Link>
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
        <div className="wrap">
          <div className="next-cta reg-marks">
            <div>
              <p className="label label--rule"><b>3 MIN</b> Shop sign-up</p>
              <h2 className="h2" style={{ marginTop: 18 }}>Sign up from your phone.</h2>
              <p className="muted" style={{ marginTop: 12, maxWidth: "46ch" }}>Eight quick taps: your laser, the thickest you cut, and how to pay you. We call you within one working day to switch you on.</p>
            </div>
            <Link href="/join" className="btn btn--accent btn--lg">Sign up your shop</Link>
          </div>
        </div>
      </section>
    </>
  );
}
