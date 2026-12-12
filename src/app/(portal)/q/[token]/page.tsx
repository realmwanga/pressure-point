import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { markQuoteViewed } from "@/lib/jobs";
import { money } from "@/lib/money";
import { todayIso } from "@/lib/pricing";
import { quoteByToken } from "@/lib/portal";
import { site } from "@/lib/site";
import { quoteTerms } from "@/lib/terms";
import { acceptQuoteAction, declineQuoteAction } from "../../actions";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const d = await quoteByToken((await params).token);
  return { title: d ? `Quote ${d.quote.number}` : "Quote" };
}

const fmtDate = (iso: string | Date | null) =>
  iso ? new Date(typeof iso === "string" && iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "long", day: "numeric" }) : "";

export default async function Quote({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const d = await quoteByToken(token);
  if (!d || d.quote.status === "draft") notFound();
  const { quote: q, job, customer, parts } = d;
  // Opening the link from Ops shouldn't count as the customer having seen it.
  if (q.status === "sent" && !(await currentUser())) await markQuoteViewed(q.id);
  const expired = q.status === "sent" && !!q.validUntil && q.validUntil < todayIso();
  const open = q.status === "sent" && !expired;
  const partOf = new Map(parts.map((p) => [p.id, p]));
  const partsTotal = q.lines.reduce((s, l) => s + l.totalCents, 0);

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 20 }} className="no-print">
        <div>
          <p className="olabel">{customer.company} · {job.ref}</p>
          <h1 className="ptitle">{open ? "Your quote." : q.status === "accepted" ? "Order confirmed." : "Quote"}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a className="btn btn--ghost btn--sm" href={`/q/${token}/pdf`}>Download PDF</a>
          <Link href={`/t/${job.token}`} className="btn btn--ghost btn--sm">Order status</Link>
        </div>
      </div>

      {e && <div className="banner banner--warn" role="alert"><b>{e}</b></div>}
      {q.status === "accepted" && (
        <div className="banner banner--ok"><b>Accepted {fmtDate(q.acceptedAt)} by {q.acceptedName}{q.poNumber ? `, PO ${q.poNumber}` : ""}.</b><span>Your job is booked. Follow it on the <Link href={`/t/${job.token}`}>order status page</Link>.</span></div>
      )}
      {q.status === "declined" && <div className="banner banner--muted"><b>You declined this quote.</b><span>Changed your mind, or want it re-quoted with different quantities? Email {site.email}.</span></div>}
      {q.status === "superseded" && (
        <div className="banner banner--muted"><b>This quote has been replaced.</b>{d.newerToken ? <span><Link href={`/q/${d.newerToken}`}>Open the current quote →</Link></span> : <span>Check your email for the latest version.</span>}</div>
      )}
      {expired && <div className="banner banner--warn"><b>This quote expired on {fmtDate(q.validUntil)}.</b><span>Material prices move, so we re-check before booking. Reply to the quote email or write to {site.email} and we’ll refresh it, usually the same day.</span></div>}

      <article className="qdoc" style={{ marginTop: 20 }}>
        <header className="qdoc__head">
          <div>
            <span className="olabel">{site.name}</span>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--ink-3)" }}>Laser cutting · Canada<br />{site.email}</p>
          </div>
          <div className="qdoc__no">
            <span className="olabel">Quote</span>
            <b>{q.number}</b>
            <span>Issued {fmtDate(q.sentAt ?? q.createdAt)}</span>
            {q.validUntil && <span>Valid until {fmtDate(q.validUntil)}</span>}
          </div>
        </header>
        <div className="qdoc__to">
          <div><span className="olabel">Prepared for</span><p><b>{customer.company}</b><br />{customer.name}<br />{customer.email}</p></div>
          <div><span className="olabel">{job.deliveryMethod === "pickup" ? "Pickup" : "Deliver to"}</span><p>{job.deliveryMethod === "pickup" ? "Customer pickup" : job.deliveryAddress}</p></div>
          <div><span className="olabel">Lead time</span><p><b>{q.leadDays ? `${q.leadDays} working days` : "To be confirmed"}</b><br /><span className="muted">from order confirmation</span></p></div>
        </div>
        {q.note && <p className="qdoc__note">{q.note}</p>}
        <table>
          <thead><tr><th>Item</th><th className="num">Qty</th><th className="num hide-sm">Unit</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {q.lines.map((l, i) => {
              const p = l.partId ? partOf.get(l.partId) : undefined;
              return (
                <tr key={i}>
                  <td>{p ? <>{p.idx}. {p.name}<small>{[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</small></> : l.label}</td>
                  <td className="num">{l.qty.toLocaleString()}</td>
                  <td className="num hide-sm">{money(l.unitCents)}</td>
                  <td className="num">{money(l.totalCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="qdoc__totals">
          <div><span>Parts</span><b>{money(partsTotal)}</b></div>
          {q.deliveryCents > 0 && <div><span>Delivery</span><b>{money(q.deliveryCents)}</b></div>}
          <div><span>Subtotal</span><b>{money(q.subtotalCents)}</b></div>
          <div><span>HST {(q.taxBp / 100).toFixed(0)}%</span><b>{money(q.taxCents)}</b></div>
          <div className="qdoc__grand"><span>Total CAD</span><b>{money(q.totalCents)}</b></div>
        </div>
        <div className="qdoc__terms">
          <span className="olabel">Terms</span>
          <ul>{quoteTerms.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </article>

      {open && (
        <div className="accept" id="accept">
          <form action={acceptQuoteAction.bind(null, token)} className="accept__box">
            <h2>Accept and place the order</h2>
            <p>We book the shop as soon as you accept. You’ll get a confirmation email and updates as it’s cut.</p>
            <div className="grid g-2">
              <label className="field"><span>Your name</span><input name="name" className="input" required autoComplete="name" defaultValue={customer.name} /></label>
              <label className="field"><span>PO number (optional)</span><input name="po" className="input" /></label>
            </div>
            <label className="check"><input type="checkbox" name="agree" required /><span>I’ve checked the parts, quantities and material above, and accept this quote and its terms.</span></label>
            <button className="btn btn--accent">Accept {money(q.totalCents)}</button>
          </form>
          <form action={declineQuoteAction.bind(null, token)} className="accept__box accept__box--alt">
            <h2>Not this time?</h2>
            <p>A one-line reason helps us quote better next time. Or just reply to the email if you want something changed.</p>
            <label className="field"><span>Reason (optional)</span>
              <select name="reason" className="select" defaultValue="">
                <option value="">Prefer not to say</option>
                <option>Price too high</option>
                <option>Lead time too long</option>
                <option>Project cancelled or on hold</option>
                <option>Went with another supplier</option>
                <option>Need changes to the design or quantities</option>
              </select>
            </label>
            <button className="btn btn--ghost">Decline quote</button>
          </form>
        </div>
      )}
    </>
  );
}
