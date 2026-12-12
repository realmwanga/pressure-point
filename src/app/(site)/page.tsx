import Link from "next/link";
import { AskFindButton } from "@/components/FindWidget";
import { HeroDrawing } from "@/components/HeroDrawing";
import { Arrow } from "@/components/Icons";
import { site } from "@/lib/site";

const steps = [
  { t: "Tell FIND what you need", b: "In your own words. A bracket, a sign, a replacement part. No forms to figure out." },
  { t: "Add your file", b: "A drawing, a CAD file, or even a photo or sketch. FIND helps you fill in the rest." },
  { t: "A person checks it", b: "Every request is checked by our team. You get one firm price, then we get it cut." },
];

const tiles = [
  { k: "One price", t: "One firm quote", b: `In ${site.quoteTurnaround}. No haggling, no calling around. One price for the whole job, and one invoice.` },
  { k: "Checked by people", t: "Nothing is automatic", b: "A person looks at every drawing before it is quoted or cut." },
  { k: "Tracked", t: "You always know where it is", b: "A private tracking page and an email at every step, from quote to delivery." },
  { k: "Materials", t: "Steel, stainless, aluminum", b: "Thin sheet to thick plate. One-offs, prototypes and production runs." },
];

export default function Home() {
  return (
    <>
      <section className="hero grid-paper">
        <div className="wrap hero__grid">
          <div>
            <div className="hero__kicker">
              <span className="label"><b>●</b> Laser cutting</span>
              <span className="label">Shipping across Canada</span>
              <span className="label">Firm quote in {site.quoteTurnaround}</span>
            </div>
            <h1 className="h-display hero__title">
              Send the file. <span className="accent">We&rsquo;ll get it cut.</span>
            </h1>
            <p className="lead hero__lead">
              Metal parts cut by trusted shops in {site.shopRegion}, delivered anywhere in Canada. Not sure what to send? FIND will walk you through it, one simple step at a time.
            </p>
            <div className="btn-row hero__actions">
              <AskFindButton className="btn btn--accent">Start with FIND <Arrow /></AskFindButton>
              <Link href="/rfq" className="btn btn--ghost">I have my file ready</Link>
            </div>
          </div>
          <div className="hero__art">
            <HeroDrawing />
          </div>
        </div>
      </section>

      <section className="hs">
        <div className="wrap">
          <div className="hs-find">
            <div className="hs-find__copy">
              <p className="hs-find__k">Meet FIND <span aria-hidden="true">●</span></p>
              <h2 className="hs-find__t">Your parts helper. Ordering in three easy steps.</h2>
              <ol className="hs-steps">
                {steps.map((s, i) => (
                  <li key={s.t}>
                    <span className="hs-steps__n">{i + 1}</span>
                    <div><b>{s.t}</b><p>{s.b}</p></div>
                  </li>
                ))}
              </ol>
              <p className="hs-find__human">FIND doesn&rsquo;t give prices. A person checks every drawing and sends one firm quote.</p>
              <AskFindButton className="btn btn--accent">Talk to FIND <Arrow /></AskFindButton>
            </div>
            <div className="hs-chat" aria-hidden="true">
              <div className="hs-chat__head"><b>FIND</b><span>Laser parts helper</span><small>I don&rsquo;t give prices. A person checks every drawing and sends one firm quote.</small></div>
              <div className="hs-chat__log">
                <p className="hs-chat__m hs-chat__m--me">I need 20 steel plates with 4 holes. I only have a sketch.</p>
                <p className="hs-chat__m">No problem. Send me a photo of the sketch. How thick should they be, and when do you need them?</p>
                <p className="hs-chat__m hs-chat__m--me">1/4 inch. By the end of the month.</p>
                <p className="hs-chat__m">Got it. Your request is filled in. Add the photo and press send, and the team will check it.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap">
          <div className="hs-tiles">
            {tiles.map((t) => (
              <div className="hs-tile" key={t.t}>
                <span className="hs-tile__k">{t.k}</span>
                <h3 className="hs-tile__t">{t.t}</h3>
                <p>{t.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="hs hs--tight">
        <div className="wrap hs-links">
          <Link href="/how-it-works" className="hs-link">
            <span className="hs-tile__k">How it works</span>
            <b>From your file to your door, step by step</b>
            <span className="hs-link__go">See how it works <Arrow /></span>
          </Link>
          <Link href="/rfq" className="hs-link hs-link--accent">
            <span className="hs-tile__k">Ready now?</span>
            <b>Send your file. Firm quote in {site.quoteTurnaround}</b>
            <span className="hs-link__go">Get a quote <Arrow /></span>
          </Link>
          <Link href="/partners" className="hs-link hs-link--dark">
            <span className="hs-tile__k">Run a laser shop?</span>
            <b>We bring the work. You cut the parts.</b>
            <span className="hs-link__go">Become a partner shop <Arrow /></span>
          </Link>
        </div>
      </section>
    </>
  );
}
