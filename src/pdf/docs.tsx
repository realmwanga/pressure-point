import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { Customer, Design, EventRow, FileRow, Job, Part, Quote, Shop, ShopRequest } from "@/db/schema";
import { money } from "@/lib/money";
import { addDays } from "@/lib/pricing";
import { site } from "@/lib/site";
import { PIPELINE, customerLabel, pipelineFor, stageAt, statusLabel } from "@/lib/status";
import { quoteTerms, shopTerms } from "@/lib/terms";
import { C, Doc, Facts, PartDrawing, Section, Steps, Table, Two, fmtDay, fmtStamp, s } from "./kit";

const spec = (p: Part) => [p.material, p.thickness, p.finish].filter(Boolean).join(" · ");
const fileOf = (files: FileRow[]) => { const m = new Map(files.map((f) => [f.id, f])); return (p: Part) => (p.fileId ? m.get(p.fileId) : undefined); };

/* ---------- customer quote ---------- */

export function QuotePdf({ q, job, customer, parts }: { q: Quote; job: Job; customer: Customer; parts: Part[] }) {
  const partOf = new Map(parts.map((p) => [p.id, p]));
  const partsTotal = q.lines.reduce((t, l) => t + l.totalCents, 0);
  const state = q.status === "accepted" ? `Accepted ${fmtDay(q.acceptedAt)} by ${q.acceptedName}${q.poNumber ? `, PO ${q.poNumber}` : ""}`
    : q.status === "superseded" ? "Replaced by a newer quote" : q.status === "declined" ? "Declined" : "";
  return (
    <Doc kind="Quote" number={q.number} title={q.status === "accepted" ? "Order confirmation" : "Your quote"} audience={`Prepared for ${customer.company}`}
      meta={[`Issued ${fmtDay(q.sentAt ?? q.createdAt)}`, q.validUntil ? `Valid until ${fmtDay(q.validUntil)}` : "", `Reference ${job.ref}`]}>
      {state ? <Text style={[s.note, { backgroundColor: q.status === "accepted" ? "#e8f4ec" : C.warn }]}>{state}</Text> : null}
      <View style={s.sec}>
        <Facts items={[
          ["Prepared for", <View><Text style={{ fontWeight: 700, marginTop: 2 }}>{customer.company}</Text><Text>{customer.name}</Text><Text style={s.muted}>{customer.email}</Text></View>],
          [job.deliveryMethod === "pickup" ? "Pickup" : "Deliver to", job.deliveryMethod === "pickup" ? "Customer pickup" : job.deliveryAddress ?? ""],
          ["Lead time", q.leadDays ? `${q.leadDays} working days from order` : "To be confirmed"],
        ]} />
      </View>
      {q.note ? <Text style={s.note}>{q.note}</Text> : null}
      <Section title="Items">
        <Table
          cols={[{ h: "Item", w: 52 }, { h: "Qty", w: 12, align: "right" }, { h: "Unit", w: 16, align: "right" }, { h: "Amount", w: 20, align: "right" }]}
          rows={q.lines.map((l) => {
            const p = l.partId ? partOf.get(l.partId) : undefined;
            return [p ? <Two a={`${p.idx}. ${p.name}`} b={spec(p)} /> : l.label, l.qty.toLocaleString(), money(l.unitCents), money(l.totalCents)];
          })}
          foot={[
            ["Parts", money(partsTotal)],
            ...(q.deliveryCents ? ([["Delivery", money(q.deliveryCents)]] as [string, string][]) : []),
            ["Subtotal", money(q.subtotalCents)],
            [`HST ${(q.taxBp / 100).toFixed(0)}%`, money(q.taxCents)],
            ["Total CAD", money(q.totalCents), true],
          ]}
        />
      </Section>
      <Section title="Terms" wrap={false}>
        {quoteTerms.map((t) => <Text key={t} style={{ marginBottom: 3, color: C.ink2 }}>·  {t}</Text>)}
      </Section>
      {q.status === "sent" ? <Text style={[s.muted, { marginTop: 14 }]}>To accept, open the quote link in your email, or reply to it with your PO.</Text> : null}
    </Doc>
  );
}

/* ---------- customer progress report ---------- */

export function ProgressPdf({ job, customer, parts, files, quote, events, drew, approved }: {
  job: Job; customer: Customer; parts: Part[]; files: FileRow[]; quote: Quote | null; events: EventRow[]; drew: boolean; approved: boolean;
}) {
  const steps = pipelineFor(drew);
  const at = stageAt(steps, job.status, approved);
  const when = (key: string) => events.find((e) => e.kind === key)?.at;
  const f = fileOf(files);
  return (
    <Doc kind="Progress report" number={job.ref} title={approved && job.status === "new" ? "Drawing approved, being priced" : customerLabel(job.status)} audience={`For ${customer.company}`}
      meta={[`As of ${fmtStamp(new Date())}`, job.customerPo ? `Your PO ${job.customerPo}` : ""]}>
      <Text style={s.lead}>{customer.company} · {parts.length} part{parts.length === 1 ? "" : "s"}, {parts.reduce((t, p) => t + p.quantity, 0).toLocaleString()} pcs</Text>
      {at >= 0 && <Steps at={at} steps={steps.map((p, i) => {
        const d = i === 0 ? job.createdAt : when(p.key === "quoted" ? "quote_ready" : p.key === "drawing" ? "drawing" : p.key) ?? (p.key === "ordered" ? when("accepted") : undefined);
        return { label: p.customer, date: d ? fmtDay(d) : undefined };
      })} />}
      <Section title="Order details">
        <Facts items={[
          ["Reference", job.ref],
          ["Needed by", job.requiredBy ? fmtDay(job.requiredBy) : "Flexible"],
          [job.deliveryMethod === "pickup" ? "Pickup" : "Deliver to", job.deliveryMethod === "pickup" ? "From the shop" : job.deliveryAddress ?? ""],
          ["Status", customerLabel(job.status)],
          ["Quote", quote ? `${quote.number} · ${money(quote.totalCents)} incl. HST` : ""],
          ["Tracking", job.trackingNumber ? `${job.carrier ?? ""} ${job.trackingNumber}`.trim() : ""],
          ["Expected", job.eta ? fmtDay(job.eta) : ""],
        ]} />
      </Section>
      <Section title={`Parts · ${parts.length}`}>
        <Table cols={[{ h: "Part", w: 46 }, { h: "Qty", w: 12, align: "right" }, { h: "Size", w: 42, align: "right" }]}
          rows={parts.map((p) => { const d = f(p)?.dxf; return [<Two a={`${p.idx}. ${p.name}`} b={spec(p)} />, p.quantity.toLocaleString(), d ? `${Math.round(d.width)} × ${Math.round(d.height)} mm` : "No drawing yet"]; })} />
      </Section>
      {events.length > 0 && (
        <Section title="Updates">
          {events.map((e) => (
            <View key={e.id} style={[s.row, { paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: C.soft }]} wrap={false}>
              <Text style={{ width: "24%", fontFamily: "Mono", fontSize: 8, color: C.ink3 }}>{fmtStamp(e.at)}</Text>
              <Text style={{ width: "76%" }}>{e.message}</Text>
            </View>
          ))}
        </Section>
      )}
      <Text style={[s.muted, { marginTop: 16 }]}>Questions about {job.ref}? Write to {site.email}.</Text>
    </Doc>
  );
}

/* ---------- shop job sheet / purchase order (blind: no customer details) ---------- */

export function ShopSheetPdf({ req, shop, job, parts, files }: {
  req: ShopRequest; shop: Shop; job: { ref: string; status: string; requiredBy: string | null; certifications: string[]; nda: boolean; delivery: string }; parts: Part[]; files: FileRow[];
}) {
  const po = req.status === "awarded";
  const f = fileOf(files);
  const shipBy = job.requiredBy ? addDays(job.requiredBy, -2) : null;
  return (
    <Doc kind={po ? "Purchase order" : "Request for quote"} number={job.ref} title={po ? `Purchase order for ${shop.name}` : `Can you quote ${job.ref}?`} audience={`For ${shop.name}`}
      meta={[po ? `Issued ${fmtDay(req.respondedAt ?? req.sentAt)}` : `Sent ${fmtDay(req.sentAt)}`, req.respondBy && !po ? `Price needed by ${fmtDay(req.respondBy)}` : ""]}>
      <View style={s.sec}>
        <Facts items={[
          ["Shop", <View><Text style={{ fontWeight: 700, marginTop: 2 }}>{shop.name}</Text><Text>{shop.contactName}</Text>{shop.city ? <Text style={s.muted}>{shop.city}</Text> : null}</View>],
          ["Ship by", shipBy ? fmtDay(shipBy) : po && req.leadDays ? `${req.leadDays} working days as quoted` : "Give us your lead time"],
          [po ? "PO amount" : "Your price", req.totalCents != null ? `${money(req.totalCents)}${shop.hstNumber ? " + HST" : ""}` : "Not priced yet"],
          ["Lead time", req.leadDays ? `${req.leadDays} working days` : ""],
          ["Delivery", job.delivery === "pickup" ? "Customer picks up from you" : "We book the pickup"],
          ["Paperwork", job.certifications.length ? job.certifications.join(", ") : ""],
        ]} />
      </View>
      {job.nda ? <Text style={s.note}>Confidential drawings. Do not share or reuse.</Text> : null}
      {req.message ? <Text style={s.note}>{req.message}</Text> : null}
      <Section title={`Parts · ${parts.length}`}>
        <Table cols={[{ h: "Part", w: 20, mono: true }, { h: "Material and edge", w: 48 }, { h: "Qty", w: 12, align: "right" }, { h: "Size", w: 20, align: "right" }]}
          rows={parts.map((p) => { const d = f(p)?.dxf; return [`${job.ref}-P${p.idx}`, spec(p), p.quantity.toLocaleString(), d ? `${Math.round(d.width)} × ${Math.round(d.height)} mm` : ""]; })} />
        {parts.map((p) => { const d = f(p)?.dxf; return d ? <PartDrawing key={p.id} dxf={d} label={`${job.ref}-P${p.idx} · ${p.quantity.toLocaleString()} pcs`} height={120} /> : null; })}
      </Section>
      <Section title={po ? "This order" : "How to quote"} wrap={false}>
        {(po
          ? ["This document is our purchase order for the parts above at the price shown.", "Cut 1:1 from the job files. Mark progress from the job link so we can keep our customer posted.", "We pay within 7 days of pickup. No invoice needed: we send you a self-bill statement."]
          : [...shopTerms, "Reply with one total price for the whole job and your lead time, from the job link or by text."]
        ).map((t) => <Text key={t} style={{ marginBottom: 3, color: C.ink2 }}>·  {t}</Text>)}
      </Section>
    </Doc>
  );
}

/* ---------- design brief (for the designer) ---------- */

export function BriefPdf({ d, job, parts, files }: { d: Design; job: Job; parts: Part[]; files: { name: string }[] }) {
  return (
    <Doc kind="Design brief" number={`${job.ref} · R${d.n}`} title={`Drawing needed for ${job.ref}`} audience="Internal: keep customer details private"
      meta={[`Sent ${fmtDay(d.sentAt)}`, d.designerName ? `For ${d.designerName}` : "", job.requiredBy ? `Parts needed by ${fmtDay(job.requiredBy)}` : ""]}>
      <Section title="Brief">
        <Text style={s.pre}>{d.brief}</Text>
      </Section>
      <Section title={`Parts · ${parts.length}`}>
        <Table cols={[{ h: "Part", w: 50 }, { h: "Qty", w: 14, align: "right" }, { h: "Material and edge", w: 36 }]}
          rows={parts.map((p) => [`${p.idx}. ${p.name}`, p.quantity.toLocaleString(), spec(p)])} />
      </Section>
      {files.length > 0 && (
        <Section title="Customer photos and sketches">
          {files.map((f) => <Text key={f.name} style={{ fontFamily: "Mono", fontSize: 8.5 }}>{f.name}</Text>)}
          <Text style={[s.muted, { marginTop: 4 }]}>Download them from the link in the brief email.</Text>
        </Section>
      )}
      <Section title="Send back" wrap={false}>
        {["A DXF for each part, drawn 1:1. Say mm or inches.", "Outer profile and holes only on the cut layer. No title block or dimensions in the DXF.", "A PDF with dimensions, so the customer can check it.", "Upload from the link in the brief email. The team checks it, then the customer approves it."]
          .map((t) => <Text key={t} style={{ marginBottom: 3, color: C.ink2 }}>·  {t}</Text>)}
      </Section>
    </Doc>
  );
}

/* ---------- drawing for customer approval ---------- */

export function DrawingPdf({ d, job, customer, parts }: { d: Design; job: Job; customer: Customer; parts: Part[] }) {
  const cut = d.files.filter((f) => f.dxf);
  const state = d.status === "approved" ? `Approved ${fmtDay(d.decidedAt)} by ${d.approvedName}`
    : d.status === "changes" ? `Changes asked for ${fmtDay(d.decidedAt)}: ${d.customerComment ?? ""}`
    : d.status === "customer" ? "Waiting for your approval" : d.status === "review" ? "Draft: being checked by our team" : "";
  return (
    <Doc kind="Drawing for approval" number={`${job.ref} · V${d.n}`} title={d.status === "approved" ? "Approved drawing" : "Please check your drawing"} audience={`For ${customer.company}`}
      meta={[d.toCustomerAt ? `Sent ${fmtDay(d.toCustomerAt)}` : `Drawn ${fmtDay(d.drawnAt)}`]}>
      {state ? <Text style={[s.note, { backgroundColor: d.status === "approved" ? "#e8f4ec" : C.warn }]}>{state}</Text> : null}
      {d.teamNote && d.status !== "redo" ? <Text style={[s.lead, { marginTop: 10 }]}>{d.teamNote}</Text> : null}
      <Section title="Drawing">
        {cut.length ? cut.map((f, i) => <PartDrawing key={f.pathname} dxf={f.dxf!} label={parts[i] ? `${parts[i].idx}. ${parts[i].name} · ${parts[i].quantity.toLocaleString()} pcs` : f.name} height={190} />)
          : <Text style={s.muted}>The drawing is attached as {d.files.map((f) => f.ext.toUpperCase()).join(", ")} on the approval page.</Text>}
      </Section>
      <Section title="Parts">
        <Table cols={[{ h: "Part", w: 50 }, { h: "Qty", w: 14, align: "right" }, { h: "Material and edge", w: 36 }]}
          rows={parts.map((p) => [`${p.idx}. ${p.name}`, p.quantity.toLocaleString(), spec(p)])} />
      </Section>
      <Section title="Approval" wrap={false}>
        <Text style={{ color: C.ink2 }}>Check the overall size, the holes and the shape. Parts are cut 1:1 from this drawing. Approve it or ask for changes on the approval page; nothing is cut until you approve.</Text>
        {d.status === "approved" ? (
          <View style={[s.row, { marginTop: 14 }]}>
            <View style={{ width: "50%" }}><Text style={s.label}>Approved by</Text><Text style={{ fontWeight: 700, marginTop: 2 }}>{d.approvedName}</Text></View>
            <View style={{ width: "50%" }}><Text style={s.label}>Date</Text><Text style={{ fontWeight: 700, marginTop: 2 }}>{fmtDay(d.decidedAt)}</Text></View>
          </View>
        ) : null}
      </Section>
    </Doc>
  );
}

/* ---------- internal job summary ---------- */

export function JobSummaryPdf({ job, customer, parts, files, requests, quotes, events, rounds }: {
  job: Job; customer: Customer; parts: Part[]; files: FileRow[]; requests: { r: ShopRequest; shop: Shop }[]; quotes: Quote[]; events: EventRow[]; rounds: Design[];
}) {
  const f = fileOf(files);
  const sent = quotes.filter((q) => q.status !== "draft");
  const accepted = quotes.find((q) => q.status === "accepted");
  const awarded = requests.find((x) => x.r.status === "awarded");
  const steps = pipelineFor(job.status === "drawing" || rounds.length > 0);
  const at = stageAt(steps, job.status, rounds.some((r) => r.status === "approved"));
  return (
    <Doc kind="Job summary" number={job.ref} title={customer.company} audience="Internal: not for customers or shops"
      meta={[`As of ${fmtStamp(new Date())}`, `Received ${fmtDay(job.createdAt)}`]}>
      <Text style={s.lead}>{statusLabel(job.status)}{job.lostReason ? `: ${job.lostReason}` : ""}</Text>
      {at >= 0 && <Steps at={at} steps={steps.map((p) => ({ label: p.label }))} />}
      <Section title="Customer and request">
        <Facts items={[
          ["Customer", <View><Text style={{ fontWeight: 700, marginTop: 2 }}>{customer.company}</Text><Text>{customer.name}{customer.role ? `, ${customer.role}` : ""}</Text><Text style={s.muted}>{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</Text></View>],
          ["Needed", job.requiredBy ? `${fmtDay(job.requiredBy)}${job.dateFlexible ? " (flexible)" : ""}` : "Flexible"],
          [job.deliveryMethod === "pickup" ? "Pickup" : "Deliver to", job.deliveryMethod === "pickup" ? "Customer pickup" : job.deliveryAddress ?? ""],
          ["Customer PO", job.customerPo ?? ""],
          ["Paperwork", job.certifications.join(", ")],
          ["Source", job.referral ?? ""],
        ]} />
        {job.notes ? <Text style={s.note}>{job.notes}</Text> : null}
        {job.internalNotes ? <Text style={[s.note, { backgroundColor: "#eef2f6" }]}>Internal: {job.internalNotes}</Text> : null}
      </Section>
      <Section title={`Parts · ${parts.length}`}>
        <Table cols={[{ h: "Part", w: 44 }, { h: "Qty", w: 10, align: "right" }, { h: "Size", w: 24, align: "right" }, { h: "Cut / run", w: 22, align: "right" }]}
          rows={parts.map((p) => { const d = f(p)?.dxf; return [<Two a={`${p.idx}. ${p.name}`} b={spec(p)} />, p.quantity.toLocaleString(), d ? `${Math.round(d.width)} × ${Math.round(d.height)} mm` : "No drawing", d ? `${((d.cutLength * p.quantity) / 1000).toFixed(1)} m` : ""]; })} />
      </Section>
      {rounds.length > 0 && (
        <Section title="Drawing rounds">
          <Table cols={[{ h: "Round", w: 12 }, { h: "Status", w: 20 }, { h: "Designer", w: 22 }, { h: "Notes", w: 46 }]}
            rows={rounds.map((d) => [`R${d.n}`, d.status, d.designerName ?? d.designerEmail ?? "", [d.customerComment && `Customer: ${d.customerComment}`, d.status === "redo" && d.teamNote && `Team: ${d.teamNote}`, d.approvedName && `Approved by ${d.approvedName}`].filter(Boolean).join(" · ")])} />
        </Section>
      )}
      {requests.length > 0 && (
        <Section title="Shops">
          <Table cols={[{ h: "Shop", w: 34 }, { h: "Status", w: 18 }, { h: "Price", w: 20, align: "right" }, { h: "Lead", w: 14, align: "right" }, { h: "Asked", w: 14, align: "right" }]}
            rows={requests.map(({ r, shop }) => [<Two a={shop.name} b={shop.city} />, r.status.replace("_", " "), r.totalCents != null ? money(r.totalCents) : "", r.leadDays ? `${r.leadDays} days` : "", fmtDay(r.sentAt)])} />
        </Section>
      )}
      {sent.length > 0 && (
        <Section title="Customer quotes">
          <Table cols={[{ h: "Quote", w: 22, mono: true }, { h: "Status", w: 16 }, { h: "Subtotal", w: 20, align: "right" }, { h: "Shop cost", w: 20, align: "right" }, { h: "Margin", w: 22, align: "right" }]}
            rows={sent.map((q) => [q.number, q.status, money(q.subtotalCents), money(q.costCents), `${money(q.subtotalCents - q.costCents)} · ${((1 - q.costCents / q.subtotalCents) * 100).toFixed(0)}%`])} />
          {accepted && awarded ? <Text style={[s.lead, { fontSize: 9.5 }]}>Order {money(accepted.subtotalCents)} + HST with {awarded.shop.name} at {money(awarded.r.totalCents ?? 0)}.</Text> : null}
        </Section>
      )}
      {events.length > 0 && (
        <Section title="Timeline">
          {events.map((e) => (
            <View key={e.id} style={[s.row, { paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: C.soft }]} wrap={false}>
              <Text style={{ width: "22%", fontFamily: "Mono", fontSize: 7.5, color: C.ink3 }}>{fmtStamp(e.at)}</Text>
              <Text style={{ width: "20%", fontSize: 8, color: C.ink3 }}>{e.actor.replace(/^ops:/, "").replace(/^shop:/, "shop · ")}</Text>
              <Text style={{ width: "58%", fontSize: 8.5 }}>{e.message}</Text>
            </View>
          ))}
        </Section>
      )}
    </Doc>
  );
}

/* ---------- pipeline report (internal) ---------- */

type Row = { ref: string; status: Job["status"]; company: string; requiredBy: string | null; parts: number; qty: number; quoteTotal: number | null; quoteCost: number | null; updatedAt: Date };

export function PipelinePdf({ rows }: { rows: Row[] }) {
  const active = rows.filter((r) => PIPELINE.some((p) => p.key === r.status) && r.status !== "delivered");
  const sum = (rs: Row[], k: "quoteTotal" | "quoteCost") => rs.reduce((t, r) => t + (r[k] ?? 0), 0);
  const onOrder = active.filter((r) => ["ordered", "in_production", "ready", "shipped"].includes(r.status));
  return (
    <Doc kind="Pipeline report" title="Pipeline" audience="Internal" meta={[`As of ${fmtStamp(new Date())}`, `${active.length} open jobs`]}>
      <View style={[s.sec, s.row]}>
        {[
          ["Need a quote", String(active.filter((r) => ["new", "drawing", "quoting"].includes(r.status)).length)],
          ["Quotes out", money(sum(active.filter((r) => r.status === "quoted"), "quoteTotal"))],
          ["On order", money(sum(onOrder, "quoteTotal"))],
          ["Margin on order", money(sum(onOrder, "quoteTotal") - sum(onOrder, "quoteCost"))],
        ].map(([k, v]) => (
          <View key={k} style={{ flex: 1, borderTopWidth: 2, borderTopColor: C.navy, paddingTop: 5, marginRight: 8 }}>
            <Text style={s.label}>{k}</Text>
            <Text style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{v}</Text>
          </View>
        ))}
      </View>
      {PIPELINE.filter((p) => p.key !== "delivered").map((p) => {
        const rs = active.filter((r) => r.status === p.key);
        if (!rs.length) return null;
        return (
          <Section key={p.key} title={`${p.label} · ${rs.length}`}>
            <Table cols={[{ h: "Job", w: 14, mono: true }, { h: "Customer", w: 34 }, { h: "Parts", w: 14, align: "right" }, { h: "Needed", w: 18, align: "right" }, { h: "Quote", w: 20, align: "right" }]}
              rows={rs.map((r) => [r.ref, r.company, `${r.parts} · ${r.qty.toLocaleString()} pcs`, r.requiredBy ? fmtDay(r.requiredBy) : "Flexible", r.quoteTotal != null ? money(r.quoteTotal) : ""])} />
          </Section>
        );
      })}
      {!active.length && <Text style={[s.lead, { marginTop: 20 }]}>No open jobs.</Text>}
    </Doc>
  );
}
