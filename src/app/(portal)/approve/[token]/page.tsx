import Link from "next/link";
import { notFound } from "next/navigation";
import { DesignThread } from "@/components/DesignThread";
import { DrawingUpload } from "@/components/DrawingUpload";
import { PartPreview } from "@/components/PartPreview";
import { currentUser } from "@/lib/auth";
import { designByApprovalToken, designLinks } from "@/lib/designs";
import { uploadMode } from "@/lib/files";
import { money } from "@/lib/money";
import { site } from "@/lib/site";
import {
  acceptDrawingQuoteAction, approveDrawingAction, customerDesignMessageAction, declineDrawingQuoteAction, drawingChangesAction,
} from "../../actions";

export const metadata = { title: "Your drawing" };

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "long", day: "numeric" }) : "");

/**
 * The customer's page for the drawing service: the price for the drawing (accept or decline),
 * then the drawing itself (approve or ask for changes), messages with the designer, and the option
 * to upload their own DXF or PDF instead. No login.
 */
export default async function DrawingPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const found = await designByApprovalToken(token, !(await currentUser()));
  if (!found) notFound();
  const { design: d, full, messages, newerToken } = found;
  const { job, customer, parts } = full;
  // The customer only sees a drawing once the team has checked it and sent it.
  const files = ["customer", "approved", "changes"].includes(d.status) ? await designLinks(d.files, `${job.ref}-drawing`) : [];
  const total = (d.priceCents ?? 0) + (d.taxCents ?? 0);
  const canUpload = job.status === "drawing" && !["customer"].includes(d.status);

  const head = (() => {
    switch (d.status) {
      case "quote": return { t: "Your drawing is being priced.", s: "Our SolidWorks designer is looking at what you sent. You'll get the price by email." };
      case "quoted": return { t: "Here's the price for your drawing.", s: "Our SolidWorks designer turns your sketch or description into a cutting file. You pay us, and you check the drawing before anything is cut." };
      case "accepted": return { t: "Your drawing is booked.", s: `We'll email an invoice for ${money(total)}. The designer starts as soon as it's paid.` };
      case "declined": return { t: "You didn't go ahead with the drawing.", s: `Changed your mind, or have a drawing now? Upload it below or write to ${site.email}.` };
      case "drawing": case "review": return { t: "Your part is being drawn.", s: `${d.leadDays ? `About ${d.leadDays} business day${d.leadDays === 1 ? "" : "s"} from the start. ` : ""}You'll get it by email to check.` };
      case "customer": return { t: "Please check your drawing.", s: "Check the overall size, the holes and the shape. Nothing is cut until you approve it." };
      case "approved": return { t: "Drawing approved.", s: `We're getting it priced now. You'll have one firm quote by email in ${site.quoteTurnaround}.` };
      case "changes": return { t: "You asked for changes.", s: "Our designer is on it." };
      default: return { t: "Your drawing", s: "" };
    }
  })();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <p className="olabel">{customer.company} · {job.ref}{d.n > 1 ? ` · Version ${d.n}` : ""}</p>
          <h1 className="ptitle">{head.t}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {(d.priceCents || d.files.length > 0) && <a className="btn btn--ghost btn--sm" href={`/approve/${token}/pdf`}>Download PDF</a>}
          <Link href={`/t/${job.token}`} className="btn btn--ghost btn--sm">Order status</Link>
        </div>
      </div>
      {head.s && <p className="plead">{head.s}</p>}

      {e && <div className="banner banner--warn" role="alert"><b>{e}</b></div>}
      {d.status === "approved" && <div className="banner banner--ok"><b>Approved {fmt(d.decidedAt)} by {d.approvedName}.</b></div>}
      {d.status === "changes" && newerToken && <div className="banner banner--muted"><b>There&rsquo;s a newer version.</b><span><Link href={`/approve/${newerToken}`}>Open it →</Link></span></div>}
      {d.status === "cancelled" && <div className="banner banner--muted"><b>This drawing is no longer needed.</b><span>Questions? Email {site.email}.</span></div>}

      {d.priceCents != null && ["quoted", "accepted", "drawing", "review"].includes(d.status) && (
        <section className="psec">
          <h2>Drawing service</h2>
          <div className="dprice">
            <div><span>Drawing</span><b>{money(d.priceCents)}</b></div>
            <div><span>Tax</span><b>{money(d.taxCents ?? 0)}</b></div>
            <div><span>Total</span><b>{money(total)}</b></div>
            <div><span>Time to draw</span><b>{d.leadDays} business day{d.leadDays === 1 ? "" : "s"}</b></div>
          </div>
          {d.quoteNote && <p className="muted">Designer&rsquo;s note: “{d.quoteNote}”</p>}
          {d.acceptedAt && <p className="muted">Accepted {fmt(d.acceptedAt)} by {d.acceptedName}.{d.paidAt ? " Paid, thank you." : ""}</p>}
        </section>
      )}

      {d.status === "quoted" && (
        <div className="accept" id="accept">
          <form action={acceptDrawingQuoteAction.bind(null, token)} className="accept__box">
            <h2>Accept and book the drawing</h2>
            <p>We&rsquo;ll email you an invoice for {money(total)}. The designer starts when it&rsquo;s paid. This is for the drawing only; the cutting is quoted after you approve the drawing.</p>
            <label className="field"><span>Your name</span><input name="name" className="input" required autoComplete="name" defaultValue={customer.name} /></label>
            <button className="btn btn--accent">Accept {money(total)}</button>
          </form>
          <form action={declineDrawingQuoteAction.bind(null, token)} className="accept__box accept__box--alt">
            <h2>Not this time?</h2>
            <p>No problem. If you have a drawing yourself, you can upload it below instead.</p>
            <label className="field"><span>Reason (optional)</span>
              <select name="reason" className="select" defaultValue="">
                <option value="">Prefer not to say</option>
                <option>Price too high</option>
                <option>Takes too long</option>
                <option>I&rsquo;ll get the drawing myself</option>
                <option>Project cancelled or on hold</option>
              </select>
            </label>
            <button className="btn btn--ghost">Decline</button>
          </form>
        </div>
      )}

      {files.length > 0 && (
        <section className="psec">
          <h2>The drawing</h2>
          {d.teamNote && d.status !== "redo" && <p className="qdoc__note" style={{ padding: "12px 14px", marginBottom: 12 }}>{d.teamNote}</p>}
          {files.filter((f) => f.dxf).map((f, i) => <PartPreview key={f.pathname} dxf={f.dxf!} label={parts[i] ? `${parts[i].idx}. ${parts[i].name}` : f.name} />)}
          <ul className="flist">{files.map((f, i) => <li key={f.pathname}><a href={f.url}>{`${job.ref}-drawing-${i + 1}.${f.ext}`}</a><span className="muted">{f.ext === "pdf" ? "Drawing with dimensions" : f.ext === "dxf" ? "Cutting file" : ""}</span></li>)}</ul>
        </section>
      )}

      {d.status === "customer" && (
        <div className="accept" id="approve">
          <form action={approveDrawingAction.bind(null, token)} className="accept__box">
            <h2>Approve the drawing</h2>
            <p>We&rsquo;ll get the cutting priced right away and send you one firm quote in {site.quoteTurnaround}. Approving doesn&rsquo;t place an order.</p>
            <label className="field"><span>Your name</span><input name="name" className="input" required autoComplete="name" defaultValue={customer.name} /></label>
            <label className="check"><input type="checkbox" name="agree" required /><span>I&rsquo;ve checked the size, holes and shape, and this is the part I need.</span></label>
            <button className="btn btn--accent">Approve drawing</button>
          </form>
          <form action={drawingChangesAction.bind(null, token)} className="accept__box accept__box--alt">
            <h2>Something&rsquo;s not right?</h2>
            <p>Tell us what to change. The designer will send you a new version.</p>
            <label className="field"><span>What should change</span><textarea name="comment" className="textarea" rows={4} required placeholder="e.g. The holes should be 3/8 inch, and the plate 2 inches wider." /></label>
            <button className="btn btn--ghost">Ask for changes</button>
          </form>
        </div>
      )}

      <section className="psec">
        <h2>Parts</h2>
        <dl className="pfacts">
          {parts.map((p) => <div key={p.id}><dt>{p.idx}. {p.quantity.toLocaleString()} pcs</dt><dd>{[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</dd></div>)}
        </dl>
      </section>

      {!["cancelled", "approved"].includes(d.status) && (
        <section className="psec">
          <h2>Messages with the designer</h2>
          <DesignThread messages={messages} me="customer" action={customerDesignMessageAction.bind(null, token)}
            placeholder="Ask a question or add a detail, e.g. the holes are for 3/8 bolts." hint="Questions about the drawing? Write to the designer here. Replies come by email." />
        </section>
      )}

      {canUpload && (
        <section className="psec">
          <h2>Have a drawing already?</h2>
          <p className="muted">Upload your DXF or PDF and we&rsquo;ll skip the drawing step and get the cutting priced.</p>
          <DrawingUpload jobToken={job.token} draftId={`${job.id}-own`} mode={uploadMode()} />
        </section>
      )}
    </>
  );
}
