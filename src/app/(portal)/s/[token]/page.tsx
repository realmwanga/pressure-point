import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { currentUser } from "@/lib/auth";
import { fmtMm } from "@/lib/dxf";
import { money } from "@/lib/money";
import { addDays } from "@/lib/pricing";
import { shopJobByToken } from "@/lib/portal";
import { site } from "@/lib/site";
import { shopTerms } from "@/lib/terms";
import { shopDeclineAction, shopProgressAction, shopQuoteAction } from "../../actions";
import { ShopQuoteForm } from "./ShopQuoteForm";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const d = await shopJobByToken((await params).token, false);
  return { title: d ? `${d.job.ref} · Quote request` : "Quote request" };
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : "");

export default async function ShopJob({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const d = await shopJobByToken(token, !(await currentUser()));
  if (!d) notFound();
  const { req, shop, job, parts, files, links } = d;
  const fileById = new Map(files.map((f) => [f.id, f]));
  const linkById = new Map(links.map((l) => [l.id, l]));
  const canQuote = ["sent", "viewed", "quoted"].includes(req.status);
  const awarded = req.status === "awarded";
  const shipBy = job.requiredBy ? addDays(job.requiredBy, -2) : null;
  const totalCut = parts.reduce((s, p) => s + (p.fileId ? (fileById.get(p.fileId)?.dxf?.cutLength ?? 0) * p.quantity : 0), 0);
  const totalPierce = parts.reduce((s, p) => s + (p.fileId ? (fileById.get(p.fileId)?.dxf?.pierces ?? 0) * p.quantity : 0), 0);

  const head = (() => {
    if (awarded) {
      if (job.status === "ordered") return { t: "It’s yours. Please book it in.", d: `This page is our purchase order for ${money(req.totalCents ?? 0)} + HST, ${req.leadDays} working days as quoted. Mark it in production when it’s on the table.` };
      if (job.status === "in_production") return { t: "In production.", d: "Mark it ready when the parts are cut, deburred and counted." };
      if (job.status === "ready") return { t: "Marked ready. Thank you.", d: "We’ll arrange pickup or delivery and let you know." };
      return { t: "Shipped. Thank you.", d: "This job is complete on our side." };
    }
    if (req.status === "quoted") return { t: "Thanks, we have your price.", d: "You can still change it below until we place the order. We’ll tell you either way." };
    if (req.status === "declined") return { t: "You passed on this one.", d: "No problem. Thanks for letting us know quickly." };
    if (req.status === "not_awarded") return { t: "This one went elsewhere.", d: "Thanks for quoting. Price and lead time both factor in; we’ll keep sending you work that fits." };
    if (req.status === "withdrawn") return { t: "This request was withdrawn.", d: "The job is no longer out for quote. Sorry for the noise." };
    return { t: `Can you quote ${job.ref}?`, d: `${parts.length} part${parts.length === 1 ? "" : "s"}, laser cut.${req.respondBy ? ` We’d like your price by ${fmtDate(req.respondBy)}.` : ""}` };
  })();

  return (
    <>
      <p className="olabel">For {shop.name} · {job.ref}</p>
      <h1 className="ptitle">{head.t}</h1>
      <p className="plead">{head.d}</p>
      {e && <div className="banner banner--warn" role="alert"><b>{e}</b></div>}

      <div className="blind">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M8 4.5v4.5M8 11v.5" stroke="currentColor" strokeWidth="1.6" /></svg>
        <span>This job comes through {site.name}. We handle the customer, payment and delivery, so you just cut. Please don’t contact the end customer; send any questions to <a href={`mailto:${site.email}?subject=${encodeURIComponent(job.ref)}`}>{site.email}</a>.</span>
      </div>

      {req.message && <div className="banner banner--muted"><b>Note from us</b><span>{req.message}</span></div>}

      <section className="psec">
        <h2>Job</h2>
        <dl className="pfacts">
          <div><dt>Reference</dt><dd>{job.ref}</dd></div>
          <div><dt>Ship by</dt><dd>{shipBy ? fmtDate(shipBy) : "Give us your lead time"}</dd></div>
          <div><dt>Delivery</dt><dd>{job.delivery === "pickup" ? "Picked up from you" : "We arrange it"}</dd></div>
          <div><dt>Paperwork</dt><dd>{job.certifications.length ? job.certifications.join(", ") : "None"}</dd></div>
          {totalCut > 0 && <div><dt>Total cut</dt><dd>{fmtMm(totalCut)} · {totalPierce.toLocaleString()} pierces</dd></div>}
          {job.nda && <div><dt>Confidential</dt><dd>Treat drawings as NDA</dd></div>}
        </dl>
      </section>

      <section className="psec">
        <h2>Parts · {parts.length}</h2>
        <div className="plist">
          {parts.map((p) => {
            const f = p.fileId ? fileById.get(p.fileId) : undefined;
            const l = p.fileId ? linkById.get(p.fileId) : undefined;
            return (
              <div className="prow" key={p.id}>
                {f?.dxf ? <PartPreview dxf={f.dxf} compact /> : <div className="prow__nofile">{f ? f.ext.toUpperCase() : "No drawing yet"}</div>}
                <div className="prow__info">
                  <b>P{p.idx}. {p.name}</b>
                  <span>{p.quantity.toLocaleString()} pcs{p.breaks ? ` (also price ${p.breaks})` : ""} · {[p.material, p.thickness].filter(Boolean).join(" · ")}</span>
                  {p.finish && <span>Edge: {p.finish}</span>}
                  {l && <span><a href={l.url} className="mono small">↓ {l.name}</a> <span className="muted small">{l.size}</span></span>}
                </div>
              </div>
            );
          })}
        </div>
        {links.length > 1 && (
          <ul className="flist">{links.map((l) => <li key={l.id}><a href={l.url}>{l.name}</a><span className="muted">{l.size}</span></li>)}</ul>
        )}
      </section>

      {canQuote && (
        <section className="psec">
          <h2>{req.status === "quoted" ? "Your price" : "Quote it"}</h2>
          <ShopQuoteForm
            action={shopQuoteAction.bind(null, token)}
            parts={parts.map((p) => ({ id: p.id, idx: p.idx, name: p.name, qty: p.quantity, spec: [p.material, p.thickness].filter(Boolean).join(" · ") }))}
            initial={{ lines: req.lines ?? [], extraCents: req.extraCents, leadDays: req.leadDays, notes: req.shopNotes ?? "" }}
            terms={shopTerms}
            update={req.status === "quoted"}
          />
          {req.status !== "quoted" && (
            <details style={{ marginTop: 14 }}>
              <summary className="mini-link" style={{ cursor: "pointer" }}>Can’t take this one?</summary>
              <form action={shopDeclineAction.bind(null, token)} className="inline-form">
                <input name="reason" className="input" placeholder="Reason (optional): booked up, wrong material…" style={{ width: "min(420px, 100%)" }} />
                <button className="btn btn--ghost btn--sm">Pass on this job</button>
              </form>
            </details>
          )}
        </section>
      )}

      {awarded && ["ordered", "in_production"].includes(job.status) && (
        <section className="psec">
          <h2>Update progress</h2>
          <div className="prog">
            <form action={shopProgressAction.bind(null, token)}>
              <input type="hidden" name="status" value={job.status === "ordered" ? "in_production" : "ready"} />
              <input name="note" className="input" placeholder={job.status === "ordered" ? "Optional: expected finish date" : "Optional: skid count, weight, pickup hours"} />
              <button className="btn btn--accent btn--sm">{job.status === "ordered" ? "Mark in production" : "Mark ready for pickup"}</button>
            </form>
          </div>
        </section>
      )}

      {awarded && (
        <section className="psec">
          <h2>Purchase order</h2>
          <dl className="pfacts">
            <div><dt>PO</dt><dd>{job.ref}</dd></div>
            <div><dt>Amount</dt><dd>{money(req.totalCents ?? 0)} + HST</dd></div>
            <div><dt>Lead time</dt><dd>{req.leadDays} working days</dd></div>
            <div><dt>Invoice to</dt><dd>{site.name}</dd></div>
          </dl>
        </section>
      )}
    </>
  );
}
