import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { ShopFoot, ShopTop } from "@/components/shop/ShopTop";
import { currentUser } from "@/lib/auth";
import { money } from "@/lib/money";
import { addDays } from "@/lib/pricing";
import { shopJobByToken } from "@/lib/portal";
import { site } from "@/lib/site";
import { shopDeclineAction, shopProgressAction, shopQuoteAction } from "../actions";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const d = await shopJobByToken((await params).token, false);
  return { title: d ? `${d.job.ref}` : "Job" };
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : "");
const DAYS = [2, 3, 5, 7, 10];
const PASS = ["Too busy", "Wrong material", "Too thick", "Price won’t work"];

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
  const qty = parts.reduce((s, p) => s + p.quantity, 0);
  const home = shop.token ? `/shop/${shop.token}` : undefined;
  const hst = shop.hstNumber ? Math.round((req.totalCents ?? 0) * 0.13) : 0;

  const head = (() => {
    if (awarded) {
      if (job.status === "ordered") return { t: "It’s a go.", d: `This is our purchase order: ${money(req.totalCents ?? 0)}${shop.hstNumber ? " + HST" : ""}. Book it in.` };
      if (job.status === "in_production") return { t: "Cutting.", d: "Tap the button when the parts are cut, deburred and counted." };
      if (job.status === "ready") return { t: "Ready. Thanks.", d: "We’re booking the pickup and will text you the time." };
      return { t: "Picked up. Thanks.", d: "This job is done on your side." };
    }
    if (req.status === "quoted") return { t: "Thanks, we have your price.", d: "We’ll text you as soon as the customer says yes. Your price holds for 14 days." };
    if (req.status === "declined") return { t: "You passed on this one.", d: "No problem. Thanks for telling us quickly." };
    if (req.status === "not_awarded") return { t: "This one didn’t go ahead.", d: "Thanks for pricing it. We’ll keep sending work that fits." };
    if (req.status === "withdrawn") return { t: "This job was pulled.", d: "Sorry for the noise. Nothing to do." };
    return { t: "Can you do this one?", d: `${parts.length} part${parts.length === 1 ? "" : "s"} · ${qty.toLocaleString()} pcs${shipBy ? ` · ship by ${fmtDate(shipBy)}` : ""}` };
  })();

  const step = job.status === "ordered" ? 0 : job.status === "in_production" ? 1 : job.status === "ready" ? 2 : 3;

  return (
    <>
      <ShopTop who={shop.name} home={home} />
      <main className="sx__main">
        <p className="sx-ref">{job.ref}</p>
        <h1 className="sx-h" style={{ marginTop: 6 }}>{head.t}</h1>
        <p className="sx-lead">{head.d}</p>
        {e && <div className="sx-banner" role="alert">{e}</div>}
        {req.message && <div className="sx-note"><b>Note from us:</b> {req.message}</div>}

        {awarded && (
          <section className="sx-sec">
            <ol className="sxsteps">
              {["Booked in", "Cutting", "Ready for pickup", "Picked up"].map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{s}</li>)}
            </ol>
            {["ordered", "in_production"].includes(job.status) && (
              <form action={shopProgressAction.bind(null, token)} className="sx-actions">
                <input type="hidden" name="status" value={job.status === "ordered" ? "in_production" : "ready"} />
                <button className="bb bb--accent">{job.status === "ordered" ? "Start cutting →" : "Ready for pickup →"}</button>
                {job.status === "in_production" && <input name="note" className="input" placeholder="Optional: skids, weight, pickup hours" />}
              </form>
            )}
            <div className="paid" style={{ marginTop: 18 }}>
              <span className="field-label" style={{ color: "var(--ok)" }}>You get paid</span>
              <b>{money((req.totalCents ?? 0) + hst)}</b>
              <span>{shop.hstNumber ? "incl. HST · " : ""}within 7 days of pickup. We write the invoice for you.</span>
            </div>
          </section>
        )}

        <section className="sx-sec">
          <h2>{shipBy ? `Ship by ${fmtDate(shipBy)}` : "Parts"}</h2>
          {parts.map((p) => {
            const f = p.fileId ? fileById.get(p.fileId) : undefined;
            const l = p.fileId ? linkById.get(p.fileId) : undefined;
            return (
              <div className="mpart" key={p.id}>
                {f?.dxf ? <PartPreview dxf={f.dxf} compact /> : <div className="mpart__nofile">{f ? f.ext.toUpperCase() : "No file"}</div>}
                <div>
                  <b>{p.quantity.toLocaleString()} pcs</b>
                  <span>{p.material}<br />{p.thickness}</span>
                  {f?.dxf && <span className="mono" style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{Math.round(f.dxf.width)} × {Math.round(f.dxf.height)} mm · {f.dxf.pierces} pierces</span>}
                  {p.finish && p.finish !== "As cut" && <span>{p.finish}</span>}
                  {l && <a href={l.url}>↓ {l.name}</a>}
                </div>
              </div>
            );
          })}
          {links.length > 0 && (
            <details className="sx-more">
              <summary>All files ({links.length})</summary>
              {links.map((l) => <a key={l.id} href={l.url} className="jobrow" style={{ marginTop: 6 }}><div><b style={{ fontSize: 15 }}>{l.name}</b><span>{l.size}</span></div><i>↓</i></a>)}
            </details>
          )}
          <a href={`/s/${token}/pdf`} className="jobrow" style={{ marginTop: 6 }}><div><b style={{ fontSize: 15 }}>Print job details (PDF)</b><span>{awarded ? "Purchase order, " : ""}every part and drawing in one file</span></div><i>↓</i></a>
          {(job.certifications.length > 0 || job.nda) && (
            <p className="sx-note">{job.nda && <b>Confidential drawings. </b>}{job.certifications.length > 0 && `Paperwork needed: ${job.certifications.join(", ")}.`}</p>
          )}
        </section>

        {canQuote && (
          <section className="sx-sec">
            {req.status === "quoted" ? (
              <details className="sx-more"><summary>Change my price</summary><QuoteForm token={token} total={req.totalCents} lead={req.leadDays} notes={req.shopNotes} update /></details>
            ) : (
              <QuoteForm token={token} total={null} lead={null} notes={null} />
            )}
            <details className="sx-more">
              <summary>Can’t do it</summary>
              <form action={shopDeclineAction.bind(null, token)} className="opts" style={{ marginTop: 6 }}>
                {PASS.map((r) => <button key={r} name="reason" value={r} className="bb bb--ghost bb--sm">{r}</button>)}
              </form>
            </details>
          </section>
        )}

        <p className="hint" style={{ marginTop: 28 }}>
          This job comes through {site.name}. We deal with the customer, payment and delivery. Please don’t contact the customer. Questions: <a href={`mailto:${site.email}?subject=${encodeURIComponent(job.ref)}`}>{site.email}</a>
        </p>
      </main>
      <ShopFoot />
    </>
  );
}

function QuoteForm({ token, total, lead, notes, update }: { token: string; total: number | null; lead: number | null; notes: string | null; update?: boolean }) {
  return (
    <form action={shopQuoteAction.bind(null, token)} className="wz__fields" style={{ marginTop: update ? 6 : 0 }}>
      <label className="field">
        <span>Your price, whole job, before tax</span>
        <div className="price-in"><input name="total" className="input" inputMode="decimal" required defaultValue={total ? (total / 100).toFixed(2) : ""} placeholder="0.00" aria-label="Your price for the whole job" /></div>
      </label>
      <div className="field">
        <span>Working days you need</span>
        <div className="opts days">
          {DAYS.map((n) => <label className="opt" key={n}><input type="radio" name="lead" value={n} required defaultChecked={lead === n} /><span>{n}</span></label>)}
        </div>
      </div>
      <label className="field"><span>Note (optional)</span><input name="notes" className="input" defaultValue={notes ?? ""} placeholder="e.g. need to order the 304" /></label>
      <button className="bb bb--accent">{update ? "Update my price" : "Send my price →"}</button>
      <p className="hint" style={{ margin: 0 }}>Includes material, cutting and deburring. Holds for 14 days.</p>
    </form>
  );
}
