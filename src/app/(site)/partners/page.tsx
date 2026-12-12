import type { Metadata } from "next";
import Link from "next/link";
import { Arrow } from "@/components/Icons";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Laser shops: get more work, no selling",
  description: `Pressure Point sends laser cutting jobs to shops in ${site.shopRegion}. You set the price, we handle the customer, you're paid within 7 days. Free to join.`,
  alternates: { canonical: "/partners" },
};

const SignUp = ({ big = false, dark = false }: { big?: boolean; dark?: boolean }) => (
  <div className="pt-cta">
    <Link href="/partners/join" className={`btn btn--accent${big ? " btn--lg" : ""}`}>Sign up your shop <Arrow /></Link>
    <span className={`pt-cta__fine${dark ? " pt-cta__fine--dark" : ""}`}>3 minutes on your phone · free · no contract</span>
  </div>
);

const gains = [
  { k: "More work", t: "Fill your open laser hours", b: "We find businesses that need parts cut and send the jobs that fit your machine." },
  { k: "Your price", t: "You set the price", b: "Every job, you send one total price. Turn down anything you don't want. No bidding wars." },
  { k: "No paperwork", t: "Paid in 7 days, no invoices", b: "We deal with the customer, the payment and delivery. We write your invoice for you." },
];

const steps = [
  { t: "Sign up", b: "Tell us about your laser, the thickest you cut, and how to pay you. Takes about 3 minutes on your phone." },
  { t: "We call you", b: "Jake calls within one working day to say hello, answer questions and switch your shop on." },
  { t: "Jobs come by text", b: "When a job fits your machine, you get a text with a link: files, quantities and the date. Send one price and the days you need." },
  { t: "Cut it, get paid", b: "If the customer says yes, you cut the parts. We pick them up and pay you within 7 days." },
];

const deal = [
  ["It costs you nothing.", "No fees, no subscription. Your price is your price. We add our margin on top when we quote the customer."],
  ["You choose your jobs.", "Say no to anything. Busy for a few weeks? One tap on your shop page pauses new jobs."],
  ["Our customer stays ours.", "We handle the customer from start to finish. Please don't contact them directly. In return, you never have to chase anyone."],
  ["Cut to the file.", "Parts are cut 1:1 to our files at standard laser tolerances. A person checks every drawing before it reaches you."],
];

const faq = [
  ["Who are the customers?", `Businesses across Canada: manufacturers, fabricators, sign makers, farms and product companies. We check every request before it's sent to you.`],
  ["How much work will I get?", "It depends on your machine and what customers need that week. We're growing the work now, and shops that respond quickly get offered more."],
  ["Do I need a computer?", "No. Everything works from your phone: a text with a link, one page per job, big buttons."],
  ["Who's behind Pressure Point?", `A small Canadian team: Jake looks after shops and customers, Mwanga runs the system. Questions? Email ${site.email}.`],
];

export default function Partners() {
  return (
    <>
      <section className="pt-hero grid-paper">
        <div className="wrap pt-hero__in">
          <p className="label"><b>●</b> For laser cutting shops in {site.shopRegion}</p>
          <h1 className="pt-hero__t">More laser work. <span className="accent">No selling, no invoices.</span></h1>
          <p className="pt-hero__lead">We find the customers. You cut the parts and get paid within 7 days.</p>
          <SignUp big />
        </div>
      </section>

      <section className="hs">
        <div className="wrap">
          <div className="hs-tiles hs-tiles--3">
            {gains.map((g) => (
              <div className="hs-tile" key={g.t}>
                <span className="hs-tile__k">{g.k}</span>
                <h2 className="hs-tile__t">{g.t}</h2>
                <p>{g.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap">
          <div className="hs-find">
            <div className="hs-find__copy">
              <p className="hs-find__k">How it works <span aria-hidden="true">●</span></p>
              <h2 className="hs-find__t">Four steps. Most of them happen on your phone.</h2>
              <ol className="hs-steps">
                {steps.map((s, i) => (
                  <li key={s.t}><span className="hs-steps__n">{i + 1}</span><div><b>{s.t}</b><p>{s.b}</p></div></li>
                ))}
              </ol>
              <SignUp dark />
            </div>
            <div className="pt-phone" aria-hidden="true">
              <div className="pt-phone__sms">
                <span className="pt-phone__from">Pressure Point</span>
                <p>New laser job PP-1042: 40 pcs 1/4&Prime; mild steel, ship by Tue Dec 22. Price it here: pressurepoint.ca/s/…</p>
              </div>
              <div className="pt-phone__card">
                <span className="hs-tile__k">Your price for the whole job</span>
                <b>$ 1,294</b>
                <span className="pt-phone__days">5 working days</span>
                <span className="pt-phone__btn">Send my price</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap">
          <p className="label label--rule">The deal, in plain words</p>
          <div className="hs-tiles" style={{ marginTop: 20 }}>
            {deal.map(([t, b]) => (
              <div className="hs-tile" key={t}><h3 className="hs-tile__t">{t}</h3><p>{b}</p></div>
            ))}
          </div>
          <div style={{ marginTop: 28 }}><SignUp /></div>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap pt-faq">
          <p className="label label--rule">Questions shops ask</p>
          <dl>
            {faq.map(([q, a]) => (<div key={q}><dt>{q}</dt><dd>{a}</dd></div>))}
          </dl>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap">
          <div className="pt-final">
            <h2>Have open laser hours?</h2>
            <p>Sign up in 3 minutes. Jake will call you within one working day.</p>
            <SignUp big dark />
          </div>
        </div>
      </section>
    </>
  );
}
