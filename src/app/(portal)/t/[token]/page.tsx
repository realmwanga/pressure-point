import Link from "next/link";
import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { fmtDateTime } from "@/components/ops/bits";
import { money } from "@/lib/money";
import { trackingByToken } from "@/lib/portal";
import { site } from "@/lib/site";
import { customerLabel, pipelineFor, stageAt } from "@/lib/status";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const d = await trackingByToken((await params).token);
  return { title: d ? `${d.job.ref} · Order status` : "Order status" };
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short", month: "long", day: "numeric" }) : "");

export default async function Track({ params }: { params: Promise<{ token: string }> }) {
  const d = await trackingByToken((await params).token);
  if (!d) notFound();
  const { job, customer, parts, files, quote, events, drew, drawing } = d;
  const steps = pipelineFor(drew);
  const stage = stageAt(steps, job.status, drawing?.status === "approved");
  const closed = stage < 0;
  const fileById = new Map(files.map((f) => [f.id, f]));
  const when = (key: string) => events.find((e) => e.kind === key)?.at;

  const headline = (() => {
    switch (job.status) {
      case "drawing": return drawing?.status === "customer"
        ? { t: "Your drawing is ready to check.", d: "Please check the size, holes and shape. Once you approve it, we get it priced." }
        : { t: "We're drawing your part.", d: "Our designer is turning your description into a drawing. You'll get it by email to check before anything is priced or cut." };
      case "new": return { t: drew ? "Drawing approved." : "We have your drawings.", d: `We're checking the files and sending them to the right shop. You'll have a firm quote in ${site.quoteTurnaround}.` };
      case "quoting": return { t: "Your parts are being quoted.", d: `Our shops are pricing it now. You'll get one firm quote from us by email in ${site.quoteTurnaround}.` };
      case "quoted": return { t: "Your quote is ready.", d: quote ? `${quote.number}: ${money(quote.totalCents)} including HST${quote.validUntil ? `, valid until ${fmtDate(quote.validUntil)}` : ""}.` : "" };
      case "ordered": return { t: "Order confirmed.", d: `Thanks${job.customerPo ? ` for PO ${job.customerPo}` : ""}. Your job is booked into the shop.${quote?.leadDays ? ` Lead time is ${quote.leadDays} working days.` : ""}` };
      case "in_production": return { t: "Your parts are being cut.", d: "We'll tell you as soon as they're off the table and checked." };
      case "ready": return { t: "Cut and ready.", d: job.deliveryMethod === "pickup" ? "Your parts are ready for pickup. We'll be in touch with the details." : "Your parts are cut and checked, and we're arranging delivery." };
      case "shipped": return { t: "On the way.", d: [job.carrier && `With ${job.carrier}`, job.eta && `expected ${fmtDate(job.eta)}`].filter(Boolean).join(", ") + "." };
      case "delivered": return { t: "Delivered.", d: `Thanks for your order${customer.name ? `, ${customer.name.split(" ")[0]}` : ""}. Need more? Reorders are quicker the second time.` };
      default: return { t: job.status === "cancelled" ? "This order was cancelled." : "This request is closed.", d: `Questions? Email ${site.email} and quote ${job.ref}.` };
    }
  })();

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
        <p className="olabel">{customer.company} · {job.ref}{job.customerPo ? ` · Your PO ${job.customerPo}` : ""}</p>
        <a className="btn btn--ghost btn--sm" href={`/t/${job.token}/pdf`}>Download progress report (PDF)</a>
      </div>
      <h1 className="ptitle">{headline.t}</h1>
      <p className="plead">{headline.d}</p>

      {!closed && (
        <ol className="steps" aria-label="Order progress">
          {steps.map((p, i) => {
            const at = i === 0 ? job.createdAt : when(p.key === "quoted" ? "quote_ready" : p.key) ?? (p.key === "ordered" ? when("accepted") : undefined);
            return (
              <li key={p.key} className={i < stage ? "done" : i === stage ? "now" : ""} aria-current={i === stage ? "step" : undefined}>
                {p.customer}
                {at && i <= stage && <small>{new Date(at).toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" })}</small>}
              </li>
            );
          })}
        </ol>
      )}

      {job.status === "drawing" && drawing?.status === "customer" && (
        <div className="status-card">
          <div>
            <b>Drawing{drawing.n > 1 ? `, version ${drawing.n}` : ""}</b>
            <p>Approve it or tell us what to change. Nothing is cut until you approve.</p>
          </div>
          <Link href={`/approve/${drawing.approvalToken}`} className="btn btn--accent">Check drawing</Link>
        </div>
      )}
      {job.status === "quoted" && quote?.status === "sent" && (
        <div className="status-card">
          <div>
            <b>{money(quote.totalCents)} <span style={{ fontSize: 15, fontWeight: 400 }}>incl. HST</span></b>
            <p>{quote.leadDays ? `${quote.leadDays} working days after you accept. ` : ""}Review the line items and accept online in a minute.</p>
          </div>
          <Link href={`/q/${quote.token}`} className="btn btn--accent">Review quote</Link>
        </div>
      )}
      {job.status === "shipped" && job.trackingNumber && (
        <div className="status-card">
          <div>
            <b>{job.carrier ?? "Tracking"} {job.trackingNumber}</b>
            <p>{job.eta ? `Expected ${fmtDate(job.eta)}.` : "Tracking details from the carrier."}</p>
          </div>
          {job.trackingUrl && <a href={job.trackingUrl} target="_blank" rel="noopener" className="btn btn--accent">Track shipment</a>}
        </div>
      )}

      <section className="psec">
        <h2>Order details</h2>
        <dl className="pfacts">
          <div><dt>Reference</dt><dd>{job.ref}</dd></div>
          <div><dt>Needed by</dt><dd>{job.requiredBy ? fmtDate(job.requiredBy) : "Flexible"}</dd></div>
          <div><dt>{job.deliveryMethod === "pickup" ? "Pickup" : "Deliver to"}</dt><dd>{job.deliveryMethod === "pickup" ? "From the shop" : job.deliveryAddress}</dd></div>
          {quote?.status === "accepted" && <div><dt>Order total</dt><dd>{money(quote.totalCents)}</dd></div>}
          <div><dt>Status</dt><dd>{customerLabel(job.status)}</dd></div>
        </dl>
      </section>

      <section className="psec">
        <h2>Parts · {parts.length}</h2>
        <div className="plist">
          {parts.map((p) => {
            const f = p.fileId ? fileById.get(p.fileId) : undefined;
            return (
              <div className="prow" key={p.id}>
                {f?.dxf ? <PartPreview dxf={f.dxf} compact /> : <div className="prow__nofile">{f ? f.ext.toUpperCase() : "No file"}</div>}
                <div className="prow__info">
                  <b>{p.idx}. {p.name}</b>
                  <span>{p.quantity.toLocaleString()} pcs · {[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {events.length > 0 && (
        <section className="psec">
          <h2>Updates</h2>
          <ol className="ptl">
            {events.map((e) => <li key={e.id}><time>{fmtDateTime(e.at)}</time><span>{e.message}</span></li>)}
          </ol>
        </section>
      )}

      <p className="muted" style={{ marginTop: 40 }}>Questions about {job.ref}? Reply to any of our emails or write to <a href={`mailto:${site.email}?subject=${encodeURIComponent(job.ref)}`}>{site.email}</a>.</p>
    </>
  );
}
