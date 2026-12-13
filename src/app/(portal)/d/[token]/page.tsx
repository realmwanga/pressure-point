import { notFound } from "next/navigation";
import { DesignThread } from "@/components/DesignThread";
import { PartPreview } from "@/components/PartPreview";
import { designByDesignerToken, designLinks } from "@/lib/designs";
import { uploadMode } from "@/lib/files";
import { fileLinks } from "@/lib/jobs";
import { money } from "@/lib/money";
import { designerMessageAction, designerQuoteAction } from "../../actions";
import { DesignUpload } from "./DesignUpload";

export const metadata = { title: "Drawing job" };

/**
 * The in-house designer's page for one drawing: brief, the customer's photos, messages with the customer,
 * and the step they're on (price it, wait, draw it). No login.
 */
export default async function DesignerPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const found = await designByDesignerToken(token);
  if (!found) notFound();
  const { design: d, full, messages } = found;
  const { job, parts, files } = full;
  const [refs, sent] = await Promise.all([fileLinks(files), designLinks(d.files)]);

  const head = (() => {
    switch (d.status) {
      case "quote": return { t: "Can you price this drawing?", s: "Read the brief, ask the customer anything that's unclear, then enter your price and the business days you need." };
      case "quoted": return { t: "Price sent.", s: `You quoted ${money(d.designerCents ?? 0)} and ${d.leadDays} business days. The customer has it now. We'll email you when they accept and pay.` };
      case "accepted": return { t: "Accepted. Waiting on payment.", s: "The customer accepted your price. We'll email you to start as soon as it's paid." };
      case "declined": return { t: "The customer said no.", s: "They didn't go ahead with the drawing. Thanks for pricing it." };
      case "drawing": return { t: d.n > 1 ? `Version ${d.n}: changes needed.` : "Go ahead and draw it.", s: d.n > 1 ? "The changes are at the bottom of the brief." : `Price agreed: ${money(d.designerCents ?? 0)}, ${d.leadDays ?? "?"} business days.` };
      case "review": return { t: "Sent. Thanks.", s: "The team is checking it, then it goes to the customer to approve. If anything needs changing you'll get a new link." };
      case "customer": return { t: "With the customer.", s: "The customer is checking the drawing." };
      case "approved": return { t: "Approved.", s: "The customer approved this drawing. Thanks." };
      case "cancelled": return { t: "No longer needed.", s: "This drawing was cancelled, usually because the customer sent their own." };
      default: return { t: "This version is closed.", s: "A newer version replaced this one. Check your email for the latest link." };
    }
  })();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p className="olabel">{job.ref} · Drawing{d.n > 1 ? ` version ${d.n}` : ""}</p>
          <h1 className="ptitle">{head.t}</h1>
        </div>
        <a className="btn btn--ghost btn--sm" href={`/d/${token}/pdf`}>Download brief (PDF)</a>
      </div>
      <p className="plead">{head.s}</p>
      {e && <div className="banner banner--warn" role="alert"><b>{e}</b></div>}

      {d.status === "quote" && (
        <form action={designerQuoteAction.bind(null, token)} className="accept__box" style={{ marginTop: 20 }}>
          <h2>Your price</h2>
          <p>What you charge for this drawing, before tax. We add our fee and bill the customer. You&rsquo;re paid by us.</p>
          <div className="grid g-2">
            <label className="field"><span>Price ($)</span><input name="price" className="input" inputMode="decimal" required placeholder="e.g. 150" /></label>
            <label className="field"><span>Business days to draw it</span><input name="days" className="input" inputMode="numeric" required placeholder="e.g. 2" /></label>
          </div>
          <label className="field"><span>Note for the customer (optional)</span><textarea name="note" className="textarea" rows={2} placeholder="e.g. Includes one round of changes." /></label>
          <button className="btn btn--accent">Send price</button>
        </form>
      )}

      {d.status === "drawing" && <DesignUpload token={token} draftId={`${d.id}-design`} mode={uploadMode()} />}

      <section className="psec">
        <h2>Brief</h2>
        <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{d.brief}</p>
        {d.quoteNote && <p className="muted">Your note on the price: “{d.quoteNote}”</p>}
      </section>

      <section className="psec">
        <h2>Parts · {parts.length}</h2>
        <dl className="pfacts">
          {parts.map((p) => <div key={p.id}><dt>{p.idx}. {p.quantity} pcs</dt><dd>{[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</dd></div>)}
        </dl>
      </section>

      {refs.length > 0 && (
        <section className="psec">
          <h2>Customer photos and sketches</h2>
          <ul className="flist">{refs.map((l) => <li key={l.url}><a href={l.url}>{l.name}</a><span className="muted">{l.size}</span></li>)}</ul>
        </section>
      )}

      {sent.length > 0 && d.status !== "drawing" && (
        <section className="psec">
          <h2>What you sent</h2>
          {sent.filter((f) => f.dxf).map((f) => <PartPreview key={f.pathname} dxf={f.dxf!} label={f.name} />)}
          <ul className="flist">{sent.map((f) => <li key={f.pathname}><a href={f.url}>{f.name}</a></li>)}</ul>
          {d.designerNote && <p className="muted">“{d.designerNote}”</p>}
        </section>
      )}

      {!["cancelled", "declined", "redo", "changes"].includes(d.status) && (
        <section className="psec">
          <h2>Messages with the customer</h2>
          <DesignThread messages={messages} me="designer" action={designerMessageAction.bind(null, token)}
            placeholder="Ask the customer a question, e.g. what size are the holes?" hint="Need a measurement or a better photo? Ask here. Messages go through us, and the customer gets them by email." />
        </section>
      )}
    </>
  );
}
