import Link from "next/link";
import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { CopyButton } from "@/components/ops/CopyButton";
import { Due, Pill, StatusPill, ago, fmtDateTime } from "@/components/ops/bits";
import { fmtMm } from "@/lib/dxf";
import { baseUrl, fileLinks, getJob, getPricing, listShops } from "@/lib/jobs";
import { money } from "@/lib/money";
import { addDays, todayIso } from "@/lib/pricing";
import { pipelineFor, stageAt, stageIndex } from "@/lib/status";
import { OPEN, defaultBrief, designLinks, designsFor, getDesigner, messagesFor } from "@/lib/designs";
import { DrawingUpload } from "@/components/DrawingUpload";
import { DesignThread } from "@/components/DesignThread";
import { uploadMode } from "@/lib/files";
import {
  enterShopQuoteAction, internalNotesAction, needsDrawingAction, noteAction, recordOrderAction, requestQuotesAction,
  resendQuoteAction, reviewDrawingAction, sendBriefAction, shopRequestAction, statusAction,
  drawingPaidAction, startDrawingAction, teamDesignMessageAction,
} from "../../../actions";
import { QuoteBuilder } from "./QuoteBuilder";
import { QcPanel } from "./QcPanel";
import { getQc } from "@/lib/qc";
import { rankShops, smsHref } from "@/lib/shop-profile";
import { jobText } from "@/lib/shops";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const full = await getJob((await params).id);
  return { title: full ? `${full.job.ref} · ${full.customer.company}` : "Job" };
}

const REQ_TONE = { sent: "neutral", viewed: "info", quoted: "accent", declined: "err", awarded: "ok", not_awarded: "neutral", withdrawn: "neutral" } as const;
const Q_TONE = { draft: "neutral", sent: "info", accepted: "ok", declined: "err", superseded: "neutral" } as const;

const awardedReq = <R extends { r: { status: string } }>(reqs: R[]) => reqs.find((x) => x.r.status === "awarded");

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const full = await getJob(id);
  if (!full) notFound();
  const { job, customer, parts, files, requests, quotes, events } = full;
  const [settings, shops, origin, links, rounds, designer, qc] = await Promise.all([getPricing(), listShops(), baseUrl(), fileLinks(files), designsFor(id), getDesigner(), getQc(id)]);
  const qcHold = (qc?.openHolds.length ?? 0) > 0;
  const drew = job.status === "drawing" || rounds.length > 0;
  const round = rounds[0] ?? null; // latest drawing round
  const openRound = round && OPEN.includes(round.status) ? round : null;
  const messages = drew ? await messagesFor(id) : [];
  const roundFiles = round ? await designLinks(round.files) : [];
  const rail = pipelineFor(drew);
  const railAt = stageAt(rail, job.status, rounds.some((r) => r.status === "approved"));

  const fileById = new Map(files.map((f) => [f.id, f]));
  const totalQty = parts.reduce((s, p) => s + p.quantity, 0);
  const totalCut = parts.reduce((s, p) => s + (p.fileId ? (fileById.get(p.fileId)?.dxf?.cutLength ?? 0) * p.quantity : 0), 0);
  const stage = stageIndex(job.status);
  const closed = job.status === "lost" || job.status === "cancelled";

  const activeReqs = requests.filter((x) => x.r.status !== "withdrawn");
  const quotedReqs = requests.filter((x) => x.r.totalCents != null && ["quoted", "awarded", "not_awarded"].includes(x.r.status));
  const cheapest = [...quotedReqs].sort((a, b) => (a.r.totalCents ?? 0) - (b.r.totalCents ?? 0))[0];
  const draft = quotes.find((q) => q.status === "draft") ?? null;
  const live = quotes.find((q) => q.status === "sent" || q.status === "accepted") ?? null;
  const accepted = quotes.find((q) => q.status === "accepted") ?? null;
  const awarded = requests.find((x) => x.r.status === "awarded");
  const fitParts = parts.map((p) => {
    const d = p.fileId ? fileById.get(p.fileId)?.dxf : undefined;
    return { idx: p.idx, material: p.material, thickness: p.thickness, width: d?.width, height: d?.height };
  });
  const ranked = rankShops(shops.filter((s) => !activeReqs.some((x) => x.shop.id === s.id)), fitParts);
  const eligible = ranked.map((r) => r.shop);
  const best = ranked[0]?.fit.fits ? ranked[0] : null;
  const shipByIso = job.requiredBy ? addDays(job.requiredBy, -settings.bufferDays) : null;
  const mats = [...new Set(parts.map((p) => (p.material ?? "").replace(/\s*\(.*\)/, "")))].filter(Boolean).join(" + ");
  const summary = `${parts.length} laser part${parts.length === 1 ? "" : "s"}, ${totalQty.toLocaleString()} pcs${mats ? `, ${mats}` : ""}`;
  const trackUrl = `${origin}/t/${job.token}`;

  const next = (() => {
    if (closed) return { t: "Closed", d: job.lostReason ?? "" };
    switch (job.status) {
      case "drawing": {
        const who = round?.designerName || "the designer";
        if (!openRound) return round?.status === "declined"
          ? { t: "Customer declined the drawing price", d: "Wait for their own drawing, send a new brief, or close the job." }
          : { t: "Send the designer a brief", d: designer.email ? "No drawing came with this RFQ. Check the brief below and send it." : "Add the designer under Pricing first, so briefs go out by themselves." };
        switch (openRound.status) {
          case "quote": return { t: `Waiting on ${who}'s price`, d: `Brief sent ${ago(openRound.sentAt)}.` };
          case "quoted": return { t: "Waiting on the customer to accept the drawing price", d: `${money(openRound.priceCents ?? 0)} + tax, sent ${ago(openRound.quotedAt)}.` };
          case "accepted": return { t: "Invoice the customer, then start the drawing", d: `Accepted ${ago(openRound.acceptedAt)} by ${openRound.acceptedName}. Total ${money((openRound.priceCents ?? 0) + (openRound.taxCents ?? 0))}.` };
          case "drawing": return { t: `${who} is drawing it`, d: `Started ${ago(openRound.startedAt ?? openRound.sentAt)}${openRound.leadDays ? `, ${openRound.leadDays} business days` : ""}.` };
          case "review": return { t: "Check the drawing", d: "The designer sent it. Send it to the customer to approve, or back to the designer." };
          default: return { t: "Waiting on the customer to approve the drawing", d: `Sent ${ago(openRound.toCustomerAt)}${openRound.viewedAt ? `, opened ${ago(openRound.viewedAt)}` : ", not opened yet"}.` };
        }
      }
      case "new": return best ? { t: `Send it to ${best.shop.name}`, d: "Best fit for the material, thickness and part size. They get an email now; text them from your phone with the button after sending." } : { t: "Pick a shop", d: "No approved shop matches every part. Check the list below or ask several to bid." };
      case "quoting": return quotedReqs.length
        ? { t: "Build the customer quote", d: `${quotedReqs.length} of ${activeReqs.length} shops have priced it. Cheapest: ${cheapest?.shop.name} at ${money(cheapest?.r.totalCents ?? 0)}.` }
        : { t: "Waiting on shop prices", d: `${activeReqs.length} shop${activeReqs.length === 1 ? "" : "s"} asked. Phoned-in prices can be entered by hand.` };
      case "quoted": return { t: "Waiting on the customer", d: live ? `${live.number} sent ${ago(live.sentAt)}${live.viewedAt ? `, opened ${ago(live.viewedAt)}` : ", not opened yet"}.` : "" };
      case "ordered": return { t: "Get it into production", d: awarded ? `Awarded to ${awarded.shop.name}. The shop marks progress from its job page, or you can here.` : "Award a shop below." };
      case "in_production": return { t: "Being cut", d: awarded ? `At ${awarded.shop.name}.` : "" };
      case "ready": return { t: "Arrange delivery", d: job.deliveryMethod === "pickup" ? "Customer is picking up. Let them know it's ready." : `Ship to: ${job.deliveryAddress ?? "address on file"}` };
      case "shipped": return { t: "In transit", d: [job.carrier, job.trackingNumber, job.eta && `ETA ${job.eta}`].filter(Boolean).join(" · ") };
      default: return { t: "Delivered", d: job.deliveredAt ? `Delivered ${fmtDateTime(job.deliveredAt)}.` : "" };
    }
  })();

  return (
    <div className="owrap">
      <div className="jhead">
        <div>
          <Link href="/ops" className="olink">← Pipeline</Link>
          <h1 className="otitle"><span className="mono">{job.ref}</span> {customer.company}</h1>
          <div className="jhead__meta">
            <StatusPill status={job.status} />
            <span>Needed <Due iso={job.requiredBy} flexible={job.dateFlexible} /></span>
            <span>{parts.length} parts · {totalQty.toLocaleString()} pcs{totalCut ? ` · ${fmtMm(totalCut)} total cut` : ""}</span>
            {job.nda && <Pill tone="err">NDA requested</Pill>}
            <span className="muted">Received {fmtDateTime(job.createdAt)}</span>
          </div>
        </div>
        <div className="jhead__actions">
          <details className="menu">
            <summary className="obtn obtn--ghost">Export PDF</summary>
            <div className="menu__pop pdfmenu">
              <a href={`/ops/jobs/${job.id}/pdf`} target="_blank">Job summary <small>internal: costs, margin, shops</small></a>
              <a href={`/t/${job.token}/pdf`} target="_blank">Progress report <small>for the customer</small></a>
              {(live ?? quotes.find((q) => q.status !== "draft")) && <a target="_blank" href={`/q/${(live ?? quotes.find((q) => q.status !== "draft"))!.token}/pdf`}>Quote {(live ?? quotes.find((q) => q.status !== "draft"))!.number} <small>for the customer</small></a>}
              {(awarded ?? activeReqs[0]) && <a target="_blank" href={`/s/${(awarded ?? activeReqs[0])!.r.token}/pdf`}>{awarded ? "Purchase order + job packet" : "Shop job packet"} <small>for {(awarded ?? activeReqs[0])!.shop.name}, no customer details</small></a>}
              {round && <a target="_blank" href={`/d/${round.designerToken}/pdf`}>Design brief <small>version {round.n}</small></a>}
              {round && (round.files.length > 0 || round.priceCents != null) && <a target="_blank" href={`/approve/${round.approvalToken}/pdf`}>{round.files.length ? "Drawing for approval" : "Drawing quote"} <small>version {round.n}</small></a>}
            </div>
          </details>
          <a className="obtn obtn--ghost" href={trackUrl} target="_blank">Customer view ↗</a>
          {!closed && job.status !== "delivered" && (
            <details className="menu">
              <summary className="obtn obtn--ghost">Close job</summary>
              <form action={statusAction.bind(null, job.id)} className="menu__pop">
                <select name="status" className="select" defaultValue="lost">
                  <option value="lost">Lost</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <input name="reason" className="input" placeholder="Reason (price, lead time, no response…)" />
                <input type="hidden" name="notify" value="off" />
                <button className="obtn obtn--danger">Close job</button>
              </form>
            </details>
          )}
        </div>
      </div>

      {!closed && (
        <ol className="rail" aria-label="Job stage">
          {rail.map((p, i) => (
            <li key={p.key} className={i < railAt ? "done" : i === railAt ? "now" : ""}><span>{p.label}</span></li>
          ))}
        </ol>
      )}

      <div className="next">
        <span className="olabel">Next</span>
        <b>{next.t}</b>
        <span>{next.d}</span>
      </div>

      <div className="jgrid">
        <div className="jmain">
          {/* ---------- parts ---------- */}
          <section className="osec">
            <h2 className="osec__title">Parts</h2>
            <div className="jparts">
              {parts.map((p) => {
                const f = p.fileId ? fileById.get(p.fileId) : undefined;
                return (
                  <div className="jpart" key={p.id}>
                    {f?.dxf ? <PartPreview dxf={f.dxf} compact /> : <div className="jpart__nofile">{f ? f.name : "No DXF"}</div>}
                    <div className="jpart__info">
                      <b><span className="mono muted">{p.idx}.</span> {p.name}</b>
                      <dl>
                        <div><dt>Qty</dt><dd>{p.quantity.toLocaleString()}{p.breaks && <span className="muted"> · also {p.breaks}</span>}</dd></div>
                        <div><dt>Material</dt><dd>{p.material}</dd></div>
                        <div><dt>Thickness</dt><dd>{p.thickness}</dd></div>
                        <div><dt>Edge</dt><dd>{p.finish}</dd></div>
                        {f?.dxf && <div><dt>Cut / run</dt><dd>{fmtMm(f.dxf.cutLength * p.quantity)} · {(f.dxf.pierces * p.quantity).toLocaleString()} pierces</dd></div>}
                      </dl>
                    </div>
                  </div>
                );
              })}
            </div>
            {links.length > 0 && (
              <ul className="flist">
                {links.map((l) => <li key={l.url}><a href={l.url}>{l.name}</a><span className="muted">{l.size}</span></li>)}
              </ul>
            )}
          </section>

          {/* ---------- drawing service (RFQs that came without one) ---------- */}
          {drew && (
            <section className="osec">
              <h2 className="osec__title">Drawing <span className="muted">· paid service by our designer, approved by the customer</span></h2>
              {!openRound && job.status === "drawing" && (
                <form action={sendBriefAction.bind(null, job.id)} className="dbrief">
                  <label className="field"><span>Brief for {designer.name || "the designer"}{designer.email ? ` (${designer.email})` : ""}: they price it, then draw it</span>
                    <textarea name="brief" className="textarea" rows={10} defaultValue={round && round.status !== "approved" ? round.brief : defaultBrief(full)} required />
                  </label>
                  {!designer.email && <p className="muted small">No designer email saved yet, so nothing is emailed. Add one under <Link href="/ops/settings#designer">Pricing → Designer</Link>, or copy the designer link after sending.</p>}
                  <div className="req__actions"><button className="obtn obtn--accent">Send brief{designer.name ? ` to ${designer.name.split(" ")[0]}` : ""}</button></div>
                </form>
              )}
              {round && (
                <div className={`req req--${round.status}`}>
                  <div className="req__top">
                    <div>
                      <b>{round.n > 1 ? `Version ${round.n}` : "Drawing"}</b> <span className="muted">· {round.designerName || round.designerEmail || "designer"}</span>
                      <div className="req__sub">
                        <Pill tone={round.status === "approved" ? "ok" : ["review", "accepted"].includes(round.status) ? "accent" : ["declined", "cancelled"].includes(round.status) ? "err" : "info"}>
                          {({ quote: "pricing", quoted: "price with customer", accepted: "accepted: invoice", declined: "declined", drawing: "being drawn", review: "check it", customer: "with customer", approved: "approved", changes: "changes asked", redo: "sent back", cancelled: "cancelled" } as const)[round.status]}
                        </Pill>
                        <span className="muted">brief {ago(round.sentAt)}{round.quotedAt && ` · priced ${ago(round.quotedAt)}`}{round.acceptedAt && ` · accepted by ${round.acceptedName}`}{round.paidAt ? " · paid" : round.acceptedAt ? " · not paid yet" : ""}{round.drawnAt && ` · drawn ${ago(round.drawnAt)}`}</span>
                      </div>
                    </div>
                    {round.priceCents != null && (
                      <div className="req__price"><b>{money(round.priceCents)}</b><span>designer {money(round.designerCents ?? 0)} · margin {money(round.priceCents - (round.designerCents ?? 0))}</span></div>
                    )}
                  </div>
                  {round.status === "accepted" && (
                    <div className="dreview">
                      <form action={startDrawingAction.bind(null, job.id, round.id)} className="dreview__go">
                        <input type="hidden" name="paid" value="yes" />
                        <span className="muted small">Invoice {customer.company} {money((round.priceCents ?? 0) + (round.taxCents ?? 0))} incl. tax.</span>
                        <button className="obtn obtn--accent">Payment received: tell the designer to start</button>
                      </form>
                      <form action={startDrawingAction.bind(null, job.id, round.id)} className="dreview__go">
                        <input type="hidden" name="paid" value="no" />
                        <button className="obtn obtn--ghost obtn--xs">Start now, invoice later</button>
                      </form>
                    </div>
                  )}
                  {round.acceptedAt && !round.paidAt && round.status !== "accepted" && (
                    <form action={drawingPaidAction.bind(null, job.id, round.id)} style={{ marginTop: 8 }}><button className="obtn obtn--ghost obtn--xs">Mark drawing paid</button></form>
                  )}
                  {roundFiles.filter((f) => f.dxf).map((f) => <div key={f.pathname} className="dprev"><PartPreview dxf={f.dxf!} label={f.name} /></div>)}
                  {roundFiles.length > 0 && <ul className="flist">{roundFiles.map((f) => <li key={f.pathname}><a href={f.url}>{f.name}</a></li>)}</ul>}
                  {round.quoteNote && <p className="req__notes">Designer on the price: “{round.quoteNote}”</p>}
                  {round.designerNote && <p className="req__notes">Designer: “{round.designerNote}”</p>}
                  {round.customerComment && <p className="req__notes">Customer: “{round.customerComment}”</p>}
                  <details className="dbrief__show"><summary className="mini-link">Brief</summary><p style={{ whiteSpace: "pre-wrap" }}>{round.brief}</p></details>
                  {round.status === "review" && (
                    <div className="dreview">
                      <form action={reviewDrawingAction.bind(null, job.id, round.id)} className="dreview__go">
                        <input type="hidden" name="op" value="customer" />
                        <input name="note" className="input" placeholder="Note to the customer (optional)" />
                        <button className="obtn obtn--accent">Send to customer to approve</button>
                      </form>
                      <form action={reviewDrawingAction.bind(null, job.id, round.id)} className="dreview__go">
                        <input type="hidden" name="op" value="back" />
                        <input name="note" className="input" placeholder="What the designer should change" required />
                        <button className="obtn obtn--ghost">Send back to designer</button>
                      </form>
                    </div>
                  )}
                  <div className="req__actions">
                    {openRound && <CopyButton text={`${origin}/d/${round.designerToken}`} label="Copy designer link" />}
                    {openRound && <CopyButton text={`${origin}/approve/${round.approvalToken}`} label="Copy customer link" />}
                    {["quoted", "customer"].includes(round.status) && customer.phone && <a className="obtn obtn--ghost obtn--xs" href={smsHref(customer.phone, round.status === "quoted" ? `Hi ${customer.name.split(" ")[0]}, the price for your drawing (${job.ref}) is ready: ${origin}/approve/${round.approvalToken}` : `Hi ${customer.name.split(" ")[0]}, your drawing for ${job.ref} is ready to check: ${origin}/approve/${round.approvalToken}`)}>Text the customer</a>}
                    <a className="obtn obtn--ghost obtn--xs" target="_blank" href={`/d/${round.designerToken}/pdf`}>Brief PDF</a>
                    {(round.priceCents != null || round.files.length > 0) && <a className="obtn obtn--ghost obtn--xs" target="_blank" href={`/approve/${round.approvalToken}/pdf`}>{round.files.length ? "Drawing PDF" : "Drawing quote PDF"}</a>}
                  </div>
                </div>
              )}
              {(messages.length > 0 || openRound) && (
                <details className="dbrief__show" open={messages.length > 0}>
                  <summary className="mini-link">Messages between customer and designer ({messages.length})</summary>
                  <DesignThread messages={messages} me="team" action={teamDesignMessageAction.bind(null, job.id)} buttonClass="obtn obtn--ghost obtn--xs"
                    placeholder="Write to both the customer and the designer" />
                </details>
              )}
              {job.status === "drawing" && (
                <details className="dbrief__show">
                  <summary className="mini-link">Upload a drawing yourself (DXF or PDF): skips the drawing step</summary>
                  <DrawingUpload jobToken={job.token} draftId={`${job.id}-own`} mode={uploadMode()} asTeam compact />
                </details>
              )}
              {job.status === "drawing" && (
                <form action={needsDrawingAction.bind(null, job.id)} style={{ marginTop: 10 }}>
                  <input type="hidden" name="needs" value="no" />
                  <button className="dskip">Drawing not needed after all? Skip this step</button>
                </form>
              )}
            </section>
          )}
          {job.status === "new" && rounds.length === 0 && parts.some((p) => !p.fileId) && (
            <form action={needsDrawingAction.bind(null, job.id)} className="inline-form">
              <input type="hidden" name="needs" value="yes" />
              <span className="muted small">No cutting file on {parts.filter((p) => !p.fileId).length === parts.length ? "any part" : "some parts"}.</span>
              <button className="obtn obtn--ghost obtn--xs">Needs a drawing: use the drawing service</button>
            </form>
          )}

          {/* ---------- shop quotes ---------- */}
          <section className="osec">
            <h2 className="osec__title">Shop <span className="muted">· shops never see the customer</span></h2>
            {activeReqs.length > 0 && (
              <div className="reqs">
                {requests.map(({ r, shop }) => {
                  const total = r.totalCents;
                  return (
                    <div className={`req req--${r.status}`} key={r.id}>
                      <div className="req__top">
                        <div>
                          <b>{shop.name}</b> <span className="muted">· {shop.city}</span>
                          <div className="req__sub">
                            <Pill tone={REQ_TONE[r.status]}>{r.status.replace("_", " ")}</Pill>
                            <span className="muted">asked {ago(r.sentAt)}{r.viewedAt && ` · opened ${ago(r.viewedAt)}`}{r.enteredBy && ` · entered by ${r.enteredBy}`}</span>
                          </div>
                        </div>
                        <div className="req__price">
                          {total != null ? <><b>{money(total)}</b><span>{r.leadDays} working days</span></> : <span className="muted">No price yet</span>}
                        </div>
                      </div>
                      {r.shopNotes && <p className="req__notes">“{r.shopNotes}”</p>}
                      {r.lines && r.lines.length > 0 && (
                        <div className="req__lines">
                          {parts.map((p) => {
                            const l = r.lines!.find((x) => x.partId === p.id);
                            return l ? <span key={p.id}>{p.idx}. {money(l.unitCents)} ea</span> : null;
                          })}
                          {r.extraCents > 0 && <span>+ {money(r.extraCents)} extras</span>}
                        </div>
                      )}
                      <div className="req__actions">
                        {shop.phone && ["sent", "viewed"].includes(r.status) && <a className="obtn obtn--accent obtn--xs" href={smsHref(shop.phone, jobText(job.ref, summary, `${origin}/s/${r.token}`, shipByIso))}>Text {shop.contactName.split(" ")[0]}</a>}
                        {shop.phone && r.status === "awarded" && job.status === "ordered" && <a className="obtn obtn--accent obtn--xs" href={smsHref(shop.phone, `It's a go: ${job.ref} is yours at ${money(r.totalCents ?? 0)}. ${shipByIso ? `Ship by ${shipByIso}. ` : ""}Job page: ${origin}/s/${r.token}`)}>Text the go-ahead</a>}
                        <CopyButton text={`${origin}/s/${r.token}`} label="Copy shop link" />
                        {!["withdrawn", "declined"].includes(r.status) && (
                          <details className="menu">
                            <summary className="obtn obtn--ghost obtn--xs">{total != null ? "Edit price" : "Enter phoned-in price"}</summary>
                            <form action={enterShopQuoteAction.bind(null, job.id, r.id)} className="menu__pop menu__pop--wide">
                              <div className="grid g-2">
                                <label className="field"><span>Shop total, whole job $</span><input name="total" className="input" inputMode="decimal" required defaultValue={r.totalCents ? (r.totalCents / 100).toFixed(2) : ""} /></label>
                                <label className="field"><span>Lead (working days)</span><input name="lead" className="input" defaultValue={r.leadDays ?? ""} required /></label>
                              </div>
                              <label className="field"><span>Notes</span><input name="notes" className="input" defaultValue={r.shopNotes ?? ""} /></label>
                              <button className="obtn obtn--accent">Save shop price</button>
                            </form>
                          </details>
                        )}
                        {r.status === "quoted" && ["ordered", "in_production"].includes(job.status) && (
                          <form action={shopRequestAction.bind(null, job.id, r.id)}><input type="hidden" name="op" value="award" /><button className="obtn obtn--ghost obtn--xs">Award to this shop</button></form>
                        )}
                        {["sent", "viewed"].includes(r.status) && (
                          <>
                            <form action={shopRequestAction.bind(null, job.id, r.id)}><input type="hidden" name="op" value="decline" /><button className="obtn obtn--ghost obtn--xs">Mark declined</button></form>
                            <form action={shopRequestAction.bind(null, job.id, r.id)}><input type="hidden" name="op" value="withdraw" /><button className="obtn obtn--ghost obtn--xs">Withdraw</button></form>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {job.status === "drawing" && <p className="muted">Shops get it once the customer approves the drawing.</p>}
            {!closed && ["new", "quoting", "quoted"].includes(job.status) && (
              ranked.length ? (
                <>
                  {best && !activeReqs.length && (
                    <form action={requestQuotesAction.bind(null, job.id)} className="pick">
                      <span className="pick__tag">Best fit</span>
                      <div className="pick__name">{best.shop.name}</div>
                      <span className="muted">{[best.shop.city, best.shop.laser && [best.shop.laser.type, best.shop.laser.kw, best.shop.laser.bed].filter(Boolean).join(" "), best.shop.rating].filter(Boolean).join(" · ")}</span>
                      <ul className="fit">{best.fit.ok.map((x) => <li key={x} className="ok">{x}</li>)}{best.fit.unknown.map((x) => <li key={x} className="unk">{x}: check</li>)}</ul>
                      <input type="hidden" name="shop" value={best.shop.id} />
                      <input type="hidden" name="respondBy" value={addDays(todayIso(), 1)} />
                      <div className="pick__go">
                        <button className="obtn obtn--accent">Send to {best.shop.name} →</button>
                        <input name="message" className="input" placeholder="Note to the shop (optional)" />
                      </div>
                    </form>
                  )}
                  <div className="alts">
                    <span className="olabel">{best && !activeReqs.length ? "Or send to" : activeReqs.length ? "Send to another shop" : "Approved laser shops"}</span>
                    {ranked.filter((r) => r !== best || activeReqs.length > 0).map(({ shop: sh, fit }) => (
                      <form key={sh.id} action={requestQuotesAction.bind(null, job.id)} className={`alt${fit.fits ? "" : " alt--bad"}`}>
                        <div>
                          <b>{sh.name}</b><span className="muted"> · {sh.city ?? "—"}</span>
                          <ul className="fit">{fit.problems.map((x) => <li key={x} className="no">{x}</li>)}{fit.ok.map((x) => <li key={x} className="ok">{x}</li>)}{fit.unknown.map((x) => <li key={x} className="unk">{x}</li>)}</ul>
                        </div>
                        <input type="hidden" name="shop" value={sh.id} />
                        <input type="hidden" name="respondBy" value={addDays(todayIso(), 1)} />
                        <button className="obtn obtn--ghost obtn--xs">Send</button>
                      </form>
                    ))}
                  </div>
                  {eligible.length > 1 && (
                    <details style={{ marginTop: 12 }}>
                      <summary className="mini-link" style={{ cursor: "pointer" }}>Ask several shops to bid</summary>
                      <form action={requestQuotesAction.bind(null, job.id)} className="askform">
                        <div className="chips">
                          {ranked.map(({ shop: sh, fit }) => (
                            <label key={sh.id} className="chip">
                              <input type="checkbox" name="shop" value={sh.id} defaultChecked={fit.fits} />
                              <span>{sh.name}{sh.city ? ` · ${sh.city}` : ""}{fit.fits ? "" : " (check fit)"}</span>
                            </label>
                          ))}
                        </div>
                        <div className="grid g-2">
                          <label className="field"><span>Price needed by</span><input type="date" name="respondBy" className="input" defaultValue={addDays(todayIso(), 1)} /></label>
                          <label className="field"><span>Note to shops</span><input name="message" className="input" placeholder="e.g. Repeat job likely, 4x per year" /></label>
                        </div>
                        <button className="obtn obtn--accent">Ask them to bid</button>
                      </form>
                    </details>
                  )}
                </>
              ) : (
                <p className="muted">No approved laser shops yet. <Link href="/ops/shops">Approve a shop</Link>.</p>
              )
            )}
          </section>

          {/* ---------- customer quote ---------- */}
          {!closed && ["new", "quoting", "quoted"].includes(job.status) && (
            <section className="osec">
              <h2 className="osec__title">Customer quote</h2>
              {!quotedReqs.length && !draft && <p className="muted">Opens with the shop’s price filled in as soon as they send it. Price agreed on the phone? Use “Enter phoned-in price” on the shop above.</p>}
              {(quotedReqs.length > 0 || draft) && <QuoteBuilder
                jobId={job.id}
                parts={parts.map((p) => ({ id: p.id, idx: p.idx, name: p.name, quantity: p.quantity, material: p.material, thickness: p.thickness }))}
                bases={quotedReqs.map(({ r, shop }) => ({ id: r.id, shop: shop.name, lines: r.lines ?? [], extraCents: r.extraCents, leadDays: r.leadDays, totalCents: r.totalCents ?? 0 }))}
                defaultBasis={cheapest?.r.id ?? null}
                settings={settings}
                draft={draft ? { shopRequestId: draft.shopRequestId, markupBp: draft.markupBp, deliveryCostCents: draft.deliveryCostCents, deliveryCents: draft.deliveryCents, leadDays: draft.leadDays, note: draft.note ?? "", lines: draft.lines } : null}
              />}
            </section>
          )}

          {quotes.filter((q) => q.status !== "draft").length > 0 && (
            <section className="osec">
              <h2 className="osec__title">Quotes sent</h2>
              <table className="otable">
                <thead><tr><th>Quote</th><th>Status</th><th className="num">Subtotal</th><th className="num">Margin</th><th>Activity</th><th /></tr></thead>
                <tbody>
                  {quotes.filter((q) => q.status !== "draft").map((q) => (
                    <tr key={q.id}>
                      <td className="mono">{q.number}</td>
                      <td><Pill tone={Q_TONE[q.status]}>{q.status}</Pill></td>
                      <td className="num">{money(q.subtotalCents)}</td>
                      <td className="num">{money(q.subtotalCents - q.costCents)} <span className="muted small">{((1 - q.costCents / q.subtotalCents) * 100).toFixed(0)}%</span></td>
                      <td className="small muted">
                        {q.acceptedAt ? `Accepted ${ago(q.acceptedAt)} by ${q.acceptedName}${q.poNumber ? `, PO ${q.poNumber}` : ""}` :
                          q.declinedAt ? `Declined ${ago(q.declinedAt)}${q.declineReason ? `: ${q.declineReason}` : ""}` :
                          `Sent ${ago(q.sentAt)}${q.viewedAt ? ` · opened ${ago(q.viewedAt)}` : ""}`}
                      </td>
                      <td className="tright">
                        <a className="obtn obtn--ghost obtn--xs" href={`${origin}/q/${q.token}`} target="_blank">View ↗</a>
                        {q.status === "sent" && <form action={resendQuoteAction.bind(null, job.id, q.id)} style={{ display: "inline" }}><button className="obtn obtn--ghost obtn--xs">Resend</button></form>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {job.status === "quoted" && live?.status === "sent" && (
                <form action={recordOrderAction.bind(null, job.id)} className="inline-form">
                  <input type="hidden" name="quoteId" value={live.id} />
                  <span className="muted small">PO came by email?</span>
                  <input name="po" className="input" placeholder="Customer PO #" />
                  <button className="obtn obtn--ghost">Record order on {live.number}</button>
                </form>
              )}
            </section>
          )}

          {/* ---------- PP-QC ---------- */}
          {(qc || (awardedReq(requests) && stage >= stageIndex("ordered"))) && !closed && (
            <QcPanel jobId={job.id} q={qc} parts={parts} origin={origin} canSetUp={!!awardedReq(requests)} />
          )}

          {/* ---------- production & delivery ---------- */}
          {stage >= stageIndex("ordered") && !closed && (
            <section className="osec">
              <h2 className="osec__title">Production &amp; delivery</h2>
              <div className="prod">
                <dl className="prod__facts">
                  <div><dt>Customer PO</dt><dd>{job.customerPo ?? "—"}</dd></div>
                  <div><dt>Order value</dt><dd>{accepted ? `${money(accepted.subtotalCents)} + HST` : "—"}</dd></div>
                  <div><dt>Shop</dt><dd>{awarded ? `${awarded.shop.name} · ${money(awarded.r.totalCents ?? 0)}` : "Not awarded"}</dd></div>
                  <div><dt>Ship by</dt><dd>{job.requiredBy ? addDays(job.requiredBy, -settings.bufferDays) : "As quoted"}</dd></div>
                  <div><dt>Delivery</dt><dd>{job.deliveryMethod === "pickup" ? "Customer pickup" : job.deliveryAddress}</dd></div>
                  {job.trackingNumber && <div><dt>Tracking</dt><dd>{job.trackingUrl ? <a href={job.trackingUrl} target="_blank">{job.carrier} {job.trackingNumber}</a> : `${job.carrier ?? ""} ${job.trackingNumber}`}</dd></div>}
                </dl>
                <div className="prod__steps">
                  {qcHold && stage < stageIndex("shipped") && <p className="qcp__block"><a href="#qc">Quality hold</a>: decide it in Quality check before marking ready or shipped.</p>}
                  {(["in_production", "ready"] as const).map((s) =>
                    stage < stageIndex(s) && !(qcHold && s === "ready") ? (
                      <form key={s} action={statusAction.bind(null, job.id)} className="prod__step">
                        <input type="hidden" name="status" value={s} />
                        <input name="note" className="input" placeholder="Note for the customer (optional)" />
                        <label className="check check--inline"><input type="checkbox" name="notify" defaultChecked /><span>Email customer</span></label>
                        <button className="obtn obtn--accent">Mark {s === "ready" ? "ready" : "in production"}</button>
                      </form>
                    ) : null,
                  )}
                  {stage < stageIndex("shipped") && !qcHold && (
                    <form action={statusAction.bind(null, job.id)} className="prod__step prod__ship">
                      <input type="hidden" name="status" value="shipped" />
                      <div className="grid g-2">
                        <label className="field"><span>Carrier</span><input name="carrier" className="input" placeholder={job.deliveryMethod === "pickup" ? "Customer pickup" : "e.g. Day & Ross, own truck"} /></label>
                        <label className="field"><span>Tracking #</span><input name="trackingNumber" className="input" /></label>
                        <label className="field"><span>Tracking URL</span><input name="trackingUrl" className="input" type="url" placeholder="https://" /></label>
                        <label className="field"><span>ETA</span><input name="eta" className="input" type="date" /></label>
                      </div>
                      <label className="check check--inline"><input type="checkbox" name="notify" defaultChecked /><span>Email customer</span></label>
                      <button className="obtn obtn--accent">Mark shipped</button>
                    </form>
                  )}
                  {job.status === "shipped" && (
                    <form action={statusAction.bind(null, job.id)} className="prod__step">
                      <input type="hidden" name="status" value="delivered" />
                      <input name="note" className="input" placeholder="Received by / note (optional)" />
                      <label className="check check--inline"><input type="checkbox" name="notify" defaultChecked /><span>Email customer</span></label>
                      <button className="obtn obtn--accent">Mark delivered</button>
                    </form>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* ---------- sidebar ---------- */}
        <aside className="jside">
          <div className="card">
            <span className="olabel">Customer</span>
            <b className="card__big">{customer.company}</b>
            <span>{customer.name}{customer.role && <span className="muted"> · {customer.role}</span>}</span>
            <a href={`mailto:${customer.email}?subject=${encodeURIComponent(job.ref)}`}>{customer.email}</a>
            {customer.phone && <a href={`tel:${customer.phone}`}>{customer.phone}</a>}
            <div className="card__row"><CopyButton text={trackUrl} label="Copy tracking link" /></div>
          </div>
          <div className="card">
            <span className="olabel">Request</span>
            <dl className="kv">
              <div><dt>Needed</dt><dd>{job.requiredBy ?? "Flexible"}{job.dateFlexible && job.requiredBy ? " (flexible)" : ""}</dd></div>
              <div><dt>Delivery</dt><dd>{job.deliveryMethod === "pickup" ? "Pickup" : job.deliveryAddress}</dd></div>
              {job.certifications.length > 0 && <div><dt>Paperwork</dt><dd>{job.certifications.join(", ")}</dd></div>}
              {job.certNotes && <div><dt>Other</dt><dd>{job.certNotes}</dd></div>}
              {job.referral && <div><dt>Source</dt><dd>{job.referral}</dd></div>}
            </dl>
            {job.notes && <p className="card__notes">“{job.notes}”</p>}
          </div>
          <form action={internalNotesAction.bind(null, job.id)} className="card">
            <span className="olabel">Internal notes</span>
            <textarea name="internalNotes" className="textarea" defaultValue={job.internalNotes ?? ""} placeholder="Only the team sees this." />
            <button className="obtn obtn--ghost obtn--xs">Save notes</button>
          </form>
          <div className="card">
            <span className="olabel">Timeline</span>
            <form action={noteAction.bind(null, job.id)} className="tl__add">
              <input name="message" className="input" placeholder="Add a note or call log…" />
              <label className="check check--inline"><input type="checkbox" name="customer" /><span>Show on customer page</span></label>
              <button className="obtn obtn--ghost obtn--xs">Add</button>
            </form>
            <ol className="tl">
              {events.map((e) => (
                <li key={e.id} className={e.customerVisible ? "tl--pub" : ""}>
                  <span className="tl__when">{fmtDateTime(e.at)} · {e.actor.replace(/^ops:/, "").replace(/^shop:/, "shop · ")}</span>
                  <span>{e.message}</span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
