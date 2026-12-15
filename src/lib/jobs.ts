import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb, schema as t } from "@/db";
import type { DxfInfo, JobStatus, QuoteLine, ShopLine } from "@/db/schema";
import { fmtBytes, teamLink } from "./files";
import { newId, newToken } from "./ids";
import { esc, layout, lineTable, sendSafe, table, team } from "./mail";
import { money } from "./money";
import { DEFAULT_PRICING, addDays, price, todayIso, type PricingSettings } from "./pricing";
import { site } from "./site";
import { customerLabel } from "./status";
import { splitTotal } from "./shop-profile";

/* ---------------- helpers ---------------- */

export async function baseUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL && process.env.VERCEL_ENV === "production") return site.url;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return site.url;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function logEvent(jobId: string, actor: string, kind: string, message: string, customerVisible = false) {
  const db = await getDb();
  await db.insert(t.events).values({ id: newId(), jobId, actor, kind, message, customerVisible });
}

async function touch(jobId: string, patch: Partial<typeof t.jobs.$inferInsert> = {}) {
  const db = await getDb();
  await db.update(t.jobs).set({ ...patch, updatedAt: new Date() }).where(eq(t.jobs.id, jobId));
}

/* ---------------- settings ---------------- */

export async function getPricing(): Promise<PricingSettings> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(t.settings.key, "pricing") });
  return { ...DEFAULT_PRICING, ...((row?.value as Partial<PricingSettings>) ?? {}) };
}

export async function savePricing(v: PricingSettings) {
  const db = await getDb();
  await db
    .insert(t.settings)
    .values({ key: "pricing", value: v })
    .onConflictDoUpdate({ target: t.settings.key, set: { value: v } });
}

/* ---------------- intake ---------------- */

export type IntakePart = { name: string; material: string; thickness: string; quantity: number; breaks: string; finish: string; fileKey?: string };
export type IntakeFile = { key: string; name: string; pathname: string; size: number; ext: string; dxf: DxfInfo | null };

export async function createJob(input: {
  company: string; name: string; email: string; phone: string; role: string;
  parts: IntakePart[]; files: IntakeFile[];
  requiredBy: string; dateFlexible: boolean; deliveryMethod: "delivery" | "pickup"; deliveryAddress: string;
  nda: boolean; certifications: string[]; certNotes: string; notes: string; referral: string;
  noDrawing?: boolean;
}) {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();

  const existing = await db.query.customers.findFirst({ where: eq(t.customers.email, email) });
  const customerId = existing?.id ?? newId();
  if (existing) {
    await db.update(t.customers).set({ company: input.company, name: input.name, phone: input.phone || existing.phone, role: input.role || existing.role }).where(eq(t.customers.id, customerId));
  } else {
    await db.insert(t.customers).values({ id: customerId, company: input.company, name: input.name, email, phone: input.phone || null, role: input.role || null });
  }

  const jobId = newId();
  const token = newToken();
  // ref from the sequence: PP-1001, PP-1002, ... (retried if two RFQs land at the same moment)
  let ref = "";
  for (let attempt = 0; ; attempt++) {
    const [{ next }] = await db.select({ next: sql<number>`coalesce(max(${t.jobs.seq}), 0) + 1001 + ${attempt}`.mapWith(Number) }).from(t.jobs);
    ref = `PP-${next}`;
    try {
      await db.insert(t.jobs).values({
        id: jobId, ref, customerId, token, status: input.noDrawing ? "drawing" : "new",
        requiredBy: input.requiredBy || null, dateFlexible: input.dateFlexible,
        deliveryMethod: input.deliveryMethod, deliveryAddress: input.deliveryAddress || null,
        nda: input.nda, certifications: input.certifications, certNotes: input.certNotes || null,
        notes: input.notes || null, referral: input.referral || null,
      });
      break;
    } catch (e) {
      if (attempt >= 4) throw e;
    }
  }

  const fileIds = new Map<string, string>();
  if (input.files.length) {
    const rows = input.files.map((f) => {
      const id = newId();
      fileIds.set(f.key, id);
      return { id, jobId, name: f.name, pathname: f.pathname, size: f.size, ext: f.ext, dxf: f.dxf };
    });
    await db.insert(t.files).values(rows);
  }
  await db.insert(t.parts).values(
    input.parts.map((p, i) => ({
      id: newId(), jobId, idx: i + 1, name: p.name, material: p.material || null, thickness: p.thickness || null,
      quantity: p.quantity, breaks: p.breaks || null, finish: p.finish || null,
      fileId: p.fileKey ? fileIds.get(p.fileKey) ?? null : null,
    })),
  );
  await logEvent(jobId, "customer", "rfq", `RFQ received: ${input.parts.length} part${input.parts.length > 1 ? "s" : ""}, ${input.files.length} file${input.files.length === 1 ? "" : "s"}.`, true);
  if (input.noDrawing) await logEvent(jobId, "system", "drawing", "No drawing yet: send the designer a brief.");
  return { jobId, ref, token };
}

/* ---------------- reads ---------------- */

export async function listJobs() {
  const db = await getDb();
  const rows = await db
    .select({
      id: t.jobs.id, ref: t.jobs.ref, status: t.jobs.status, requiredBy: t.jobs.requiredBy, dateFlexible: t.jobs.dateFlexible,
      createdAt: t.jobs.createdAt, updatedAt: t.jobs.updatedAt, nda: t.jobs.nda, company: t.customers.company, contact: t.customers.name,
      parts: sql<number>`(select count(*) from parts p where p.job_id = ${t.jobs.id})`.mapWith(Number),
      qty: sql<number>`(select coalesce(sum(quantity),0) from parts p where p.job_id = ${t.jobs.id})`.mapWith(Number),
      shopQuotes: sql<number>`(select count(*) from shop_requests r where r.job_id = ${t.jobs.id} and r.status in ('quoted','awarded','not_awarded'))`.mapWith(Number),
      shopRequests: sql<number>`(select count(*) from shop_requests r where r.job_id = ${t.jobs.id} and r.status <> 'withdrawn')`.mapWith(Number),
      quoteTotal: sql<number | null>`(select subtotal_cents from quotes q where q.job_id = ${t.jobs.id} and q.status in ('sent','accepted') order by q.n desc limit 1)`.mapWith((v) => (v == null ? null : Number(v))),
      quoteCost: sql<number | null>`(select cost_cents from quotes q where q.job_id = ${t.jobs.id} and q.status in ('sent','accepted') order by q.n desc limit 1)`.mapWith((v) => (v == null ? null : Number(v))),
    })
    .from(t.jobs)
    .innerJoin(t.customers, eq(t.customers.id, t.jobs.customerId))
    .orderBy(desc(t.jobs.updatedAt));
  return rows;
}

export async function getJob(id: string) {
  const db = await getDb();
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, id) });
  if (!job) return null;
  const [customer, parts, files, requests, quotes, events] = await Promise.all([
    db.query.customers.findFirst({ where: eq(t.customers.id, job.customerId) }),
    db.query.parts.findMany({ where: eq(t.parts.jobId, id), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, id), orderBy: asc(t.files.createdAt) }),
    db
      .select({ r: t.shopRequests, shop: t.shops })
      .from(t.shopRequests)
      .innerJoin(t.shops, eq(t.shops.id, t.shopRequests.shopId))
      .where(eq(t.shopRequests.jobId, id))
      .orderBy(asc(t.shopRequests.sentAt)),
    db.query.quotes.findMany({ where: eq(t.quotes.jobId, id), orderBy: desc(t.quotes.n) }),
    db.query.events.findMany({ where: eq(t.events.jobId, id), orderBy: desc(t.events.at) }),
  ]);
  return { job, customer: customer!, parts, files, requests, quotes, events };
}
export type JobFull = NonNullable<Awaited<ReturnType<typeof getJob>>>;

export async function listShops() {
  const db = await getDb();
  return db.query.shops.findMany({ orderBy: [asc(t.shops.status), asc(t.shops.name)] });
}

export async function getShop(id: string) {
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, id) });
  if (!shop) return null;
  const [shopFiles, history] = await Promise.all([
    db.select().from(t.files).where(eq(t.files.shopId, id)),
    db
      .select({ r: t.shopRequests, ref: t.jobs.ref, jobId: t.jobs.id })
      .from(t.shopRequests)
      .innerJoin(t.jobs, eq(t.jobs.id, t.shopRequests.jobId))
      .where(eq(t.shopRequests.shopId, id))
      .orderBy(desc(t.shopRequests.sentAt)),
  ]);
  return { shop, files: shopFiles, history };
}

/* ---------------- shop quoting ---------------- */

function partSummary(p: { idx: number; name: string; quantity: number; material: string | null; thickness: string | null }) {
  return `${p.idx}. ${p.name} — ${p.quantity} pcs${p.material ? ` · ${p.material}` : ""}${p.thickness ? ` · ${p.thickness}` : ""}`;
}

export async function requestShopQuotes(jobId: string, shopIds: string[], message: string, respondBy: string, actor: string) {
  const db = await getDb();
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const shops = await db.query.shops.findMany({ where: inArray(t.shops.id, shopIds) });
  const already = new Set(full.requests.filter((x) => x.r.status !== "withdrawn").map((x) => x.shop.id));
  const origin = await baseUrl();
  const sent: string[] = [];
  for (const shop of shops) {
    if (already.has(shop.id)) continue;
    const token = newToken();
    await db.insert(t.shopRequests).values({ id: newId(), jobId, shopId: shop.id, token, message: message || null, respondBy: respondBy || null });
    sent.push(shop.name);
    await sendSafe({
      to: [shop.email],
      subject: `Quote request ${full.job.ref}: ${full.parts.length} laser part${full.parts.length > 1 ? "s" : ""}`,
      html: layout({
        heading: `Can you quote ${full.job.ref}?`,
        intro: `Hi ${esc(shop.contactName.split(" ")[0])}, we have laser cutting work that looks like a fit for ${esc(shop.name)}.${respondBy ? ` We'd like your price by <strong>${esc(respondBy)}</strong>.` : ""}`,
        body:
          (message ? `<p style="margin:0 0 14px">${esc(message)}</p>` : "") +
          table([
            ["Parts", esc(full.parts.map(partSummary).join("\n"))],
            ["Needed", full.job.requiredBy ? esc(`Ship by ${addDays(full.job.requiredBy, -2)}`) : "Flexible: give us your lead time"],
            ["Files", `${full.files.length} file${full.files.length === 1 ? "" : "s"} on the job page`],
          ]),
        cta: { href: `${origin}/s/${token}`, label: "View job and quote" },
        footer: `You're receiving this as a ${esc(site.name)} shop partner. Please don't contact the end customer directly; all questions go through us.`,
      }),
      text: `Quote request ${full.job.ref}\n${full.parts.map(partSummary).join("\n")}\n\nView and quote: ${origin}/s/${token}`,
    });
  }
  if (sent.length) {
    if (full.job.status === "new") await touch(jobId, { status: "quoting" });
    else await touch(jobId);
    await logEvent(jobId, actor, "shop_request", `Quote requested from ${sent.join(", ")}.`);
    await logEvent(jobId, "system", "quoting", "We're getting prices from our shops.", true);
  }
  return sent.length;
}

/** A shop's price: one total for the whole job, split across parts (by cut length where we have DXFs) for the quote builder. */
export async function recordShopQuote(requestId: string, v: { totalCents: number; leadDays: number; notes: string }, actor: string) {
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.id, requestId) });
  if (!req) throw new Error("Request not found");
  const [parts, files] = await Promise.all([
    db.query.parts.findMany({ where: eq(t.parts.jobId, req.jobId) }),
    db.query.files.findMany({ where: eq(t.files.jobId, req.jobId) }),
  ]);
  const dxf = new Map(files.map((f) => [f.id, f.dxf]));
  const { lines, extraCents } = splitTotal(
    parts.map((p) => ({ id: p.id, quantity: p.quantity, cut: p.fileId ? dxf.get(p.fileId)?.cutLength : undefined, pierces: p.fileId ? dxf.get(p.fileId)?.pierces : undefined })),
    v.totalCents,
  );
  const total = v.totalCents;
  await db
    .update(t.shopRequests)
    .set({
      lines, extraCents, totalCents: total, leadDays: v.leadDays, shopNotes: v.notes || null,
      status: req.status === "awarded" ? "awarded" : "quoted", respondedAt: new Date(),
      enteredBy: actor.startsWith("ops:") ? actor.slice(4) : null,
    })
    .where(eq(t.shopRequests.id, requestId));
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) });
  await logEvent(req.jobId, actor, "shop_quote", `${shop?.name} quoted ${money(total)}, ${v.leadDays} working days.`);
  await touch(req.jobId);
  if (!actor.startsWith("ops:")) {
    const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, req.jobId) });
    const origin = await baseUrl();
    await sendSafe({
      to: team(),
      subject: `${job?.ref}: ${shop?.name} quoted ${money(total)}`,
      html: layout({ heading: `${esc(shop?.name)} quoted ${esc(job?.ref)}`, body: table([["Total", money(total)], ["Lead time", `${v.leadDays} working days`], ["Notes", esc(v.notes)]]), cta: { href: `${origin}/ops/jobs/${req.jobId}`, label: "Build customer quote" } }),
      text: `${shop?.name} quoted ${money(total)} for ${job?.ref}`,
    });
  }
}

export async function declineShopRequest(requestId: string, reason: string, actor: string) {
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.id, requestId) });
  if (!req) return;
  await db.update(t.shopRequests).set({ status: "declined", shopNotes: reason || null, respondedAt: new Date() }).where(eq(t.shopRequests.id, requestId));
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) });
  await logEvent(req.jobId, actor, "shop_decline", `${shop?.name} declined${reason ? `: ${reason}` : "."}`);
  await touch(req.jobId);
}

export async function withdrawShopRequest(requestId: string, actor: string) {
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.id, requestId) });
  if (!req) return;
  await db.update(t.shopRequests).set({ status: "withdrawn" }).where(eq(t.shopRequests.id, requestId));
  await logEvent(req.jobId, actor, "shop_withdraw", "Shop request withdrawn.");
}

/* ---------------- customer quotes ---------------- */

export type QuoteDraft = {
  shopRequestId: string | null;
  markupPct: number;
  lines: { partId: string | null; label: string; qty: number; unitCostCents: number; overrideUnitCents: number | null }[];
  extraCostCents: number;
  deliveryCostCents: number;
  deliveryCents: number;
  leadDays: number | null;
  validDays: number;
  note: string;
};

export async function saveQuote(jobId: string, d: QuoteDraft, actor: string, sendNow: boolean) {
  const db = await getDb();
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const s = await getPricing();
  const r = price({ lines: d.lines, markupPct: d.markupPct, extraCostCents: d.extraCostCents, deliveryCostCents: d.deliveryCostCents, deliveryCents: d.deliveryCents }, s);
  const lines: QuoteLine[] = r.lines.map((l) => ({ partId: l.partId, label: l.label, qty: l.qty, unitCostCents: l.unitCostCents, unitCents: l.unitCents, totalCents: l.totalCents, override: l.override }));
  if (r.minOrderCents) lines.push({ partId: null, label: "Minimum order adjustment", qty: 1, unitCostCents: 0, unitCents: r.minOrderCents, totalCents: r.minOrderCents });

  const draft = full.quotes.find((q) => q.status === "draft");
  const n = draft?.n ?? (full.quotes[0]?.n ?? 0) + 1;
  const values = {
    jobId, n, number: `${full.job.ref}-Q${n}`, shopRequestId: d.shopRequestId, lines,
    markupBp: Math.round(r.effectiveMarkupPct * 100), costCents: r.costCents,
    deliveryCostCents: d.deliveryCostCents, deliveryCents: d.deliveryCents,
    subtotalCents: r.subtotalCents, taxBp: Math.round(s.taxPct * 100), taxCents: r.taxCents, totalCents: r.totalCents,
    leadDays: d.leadDays, validUntil: addDays(todayIso(), d.validDays), note: d.note || null, createdBy: actor,
  };
  let quoteId = draft?.id;
  if (draft) await db.update(t.quotes).set(values).where(eq(t.quotes.id, draft.id));
  else {
    quoteId = newId();
    await db.insert(t.quotes).values({ ...values, id: quoteId, token: newToken() });
  }
  if (sendNow) await sendQuote(quoteId!, actor);
  else await logEvent(jobId, actor, "quote_draft", `Draft ${values.number} saved: ${money(r.subtotalCents)} (margin ${money(r.marginCents)}).`);
  await touch(jobId);
  return quoteId!;
}

export async function sendQuote(quoteId: string, actor: string) {
  const db = await getDb();
  const q = await db.query.quotes.findFirst({ where: eq(t.quotes.id, quoteId) });
  if (!q) throw new Error("Quote not found");
  const full = (await getJob(q.jobId))!;
  // older open quotes are replaced by this one
  await db.update(t.quotes).set({ status: "superseded" }).where(and(eq(t.quotes.jobId, q.jobId), eq(t.quotes.status, "sent"), ne(t.quotes.id, q.id)));
  await db.update(t.quotes).set({ status: "sent", sentAt: new Date() }).where(eq(t.quotes.id, q.id));
  if (["new", "quoting", "quoted"].includes(full.job.status)) await touch(q.jobId, { status: "quoted" });
  await logEvent(q.jobId, actor, "quote_sent", `Quote ${q.number} sent: ${money(q.totalCents)} incl. HST.`);
  await logEvent(q.jobId, "system", "quote_ready", `Quote ${q.number} is ready: ${money(q.totalCents)}.`, true);

  const origin = await baseUrl();
  await sendSafe({
    to: [full.customer.email],
    subject: `Your quote ${q.number}: ${money(q.totalCents)}`,
    html: layout({
      heading: `Your quote is ready.`,
      intro: `Hi ${esc(full.customer.name.split(" ")[0])}, here is our price for ${esc(full.job.ref)}. ${q.leadDays ? `Lead time is <strong>${q.leadDays} working days</strong> from your order.` : ""} It's valid until ${esc(q.validUntil)}.`,
      body: lineTable(
        q.lines.map((l) => ({ label: l.label, qty: l.qty, unit: money(l.unitCents), total: money(l.totalCents) })),
        [
          ...(q.deliveryCents ? ([["Delivery", money(q.deliveryCents)]] as [string, string][]) : []),
          ["Subtotal", money(q.subtotalCents)],
          [`HST ${(q.taxBp / 100).toFixed(0)}%`, money(q.taxCents)],
          ["Total (CAD)", money(q.totalCents), true],
        ],
      ) + (q.note ? `<p style="margin:18px 0 0;color:#3a4651">${esc(q.note)}</p>` : ""),
      cta: { href: `${origin}/q/${q.token}`, label: "Review and accept" },
    }),
    text: `Your quote ${q.number}: ${money(q.totalCents)} incl. HST. Review and accept: ${origin}/q/${q.token}`,
  });
}

export async function acceptQuote(token: string, v: { name: string; po: string }) {
  const db = await getDb();
  const q = await db.query.quotes.findFirst({ where: eq(t.quotes.token, token) });
  if (!q || q.status !== "sent") throw new Error("This quote can no longer be accepted.");
  if (q.validUntil && q.validUntil < todayIso()) throw new Error("This quote has expired. Reply to the quote email and we'll refresh it.");
  await db.update(t.quotes).set({ status: "accepted", acceptedAt: new Date(), acceptedName: v.name, poNumber: v.po || null }).where(eq(t.quotes.id, q.id));
  await touch(q.jobId, { status: "ordered", customerPo: v.po || null, acceptedQuoteId: q.id, awardedRequestId: q.shopRequestId });
  await logEvent(q.jobId, "customer", "accepted", `Quote ${q.number} accepted by ${v.name}${v.po ? `, PO ${v.po}` : ""}. Order confirmed.`, true);

  const full = (await getJob(q.jobId))!;
  const origin = await baseUrl();
  if (q.shopRequestId) await awardShop(q.jobId, q.shopRequestId, "system");

  await sendSafe({
    to: [full.customer.email],
    subject: `Order confirmed: ${full.job.ref}`,
    html: layout({
      heading: "Order confirmed.",
      intro: `Thanks ${esc(v.name.split(" ")[0])}. ${esc(full.job.ref)} is booked${q.leadDays ? ` with a lead time of ${q.leadDays} working days` : ""}. We'll update you as it moves through the shop.`,
      body: table([["Order", esc(full.job.ref)], ["Your PO", esc(v.po)], ["Total", money(q.totalCents) + " incl. HST"]]),
      cta: { href: `${origin}/t/${full.job.token}`, label: "Track your order" },
    }),
    text: `Order confirmed: ${full.job.ref}. Track it at ${origin}/t/${full.job.token}`,
  });
  await sendSafe({
    to: team(),
    subject: `ORDER ${full.job.ref}: ${full.customer.company} accepted ${money(q.subtotalCents)}`,
    html: layout({ heading: `${esc(full.customer.company)} accepted ${esc(q.number)}`, body: table([["Value", money(q.subtotalCents)], ["Margin", money(q.subtotalCents - q.costCents)], ["PO", esc(v.po)], ["Accepted by", esc(v.name)]]), cta: { href: `${origin}/ops/jobs/${q.jobId}`, label: "Open job" } }),
    text: `${full.customer.company} accepted ${q.number}`,
  });
}

export async function declineQuote(token: string, reason: string) {
  const db = await getDb();
  const q = await db.query.quotes.findFirst({ where: eq(t.quotes.token, token) });
  if (!q || q.status !== "sent") return;
  await db.update(t.quotes).set({ status: "declined", declinedAt: new Date(), declineReason: reason || null }).where(eq(t.quotes.id, q.id));
  await logEvent(q.jobId, "customer", "declined", `Customer declined ${q.number}${reason ? `: ${reason}` : "."}`);
  await touch(q.jobId);
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, q.jobId) });
  const origin = await baseUrl();
  await sendSafe({ to: team(), subject: `${job?.ref}: quote declined`, html: layout({ heading: `${esc(q.number)} was declined`, intro: esc(reason || "No reason given."), cta: { href: `${origin}/ops/jobs/${q.jobId}`, label: "Open job" } }), text: `${q.number} declined: ${reason}` });
}

export async function markQuoteViewed(quoteId: string) {
  const db = await getDb();
  await db.update(t.quotes).set({ viewedAt: new Date() }).where(and(eq(t.quotes.id, quoteId), sql`${t.quotes.viewedAt} is null`));
}

/* ---------------- orders & production ---------------- */

export async function awardShop(jobId: string, requestId: string, actor: string) {
  const db = await getDb();
  await db.update(t.shopRequests).set({ status: "not_awarded" }).where(and(eq(t.shopRequests.jobId, jobId), inArray(t.shopRequests.status, ["quoted", "awarded"]), ne(t.shopRequests.id, requestId)));
  await db.update(t.shopRequests).set({ status: "awarded" }).where(eq(t.shopRequests.id, requestId));
  await touch(jobId, { awardedRequestId: requestId });
  const full = (await getJob(jobId))!;
  const r = full.requests.find((x) => x.r.id === requestId);
  if (!r) return;
  await logEvent(jobId, actor, "awarded", `Awarded to ${r.shop.name} at ${money(r.r.totalCents ?? 0)}.`);
  // PP-QC: every awarded job gets an inspection plan and a shop-floor link.
  const { ensureQcPlan } = await import("./qc");
  await ensureQcPlan(jobId, actor).catch((e) => console.error("[qc] plan", e));
  const origin = await baseUrl();
  await sendSafe({
    to: [r.shop.email],
    subject: `PO: ${full.job.ref} is yours`,
    html: layout({
      heading: `${esc(full.job.ref)} is awarded to you.`,
      intro: `Please treat this email as our purchase order for ${money(r.r.totalCents ?? 0)} + HST, ${r.r.leadDays ?? "?"} working days as quoted. Update progress from the job page so we can keep our customer posted.`,
      body: table([["Parts", esc(full.parts.map(partSummary).join("\n"))], ["Ship by", esc(full.job.requiredBy ? addDays(full.job.requiredBy, -2) : "As quoted")]]),
      cta: { href: `${origin}/s/${r.r.token}`, label: "Open job" },
    }),
    text: `${full.job.ref} is awarded to you. ${origin}/s/${r.r.token}`,
  });
}

export async function markOrderedManually(jobId: string, quoteId: string, po: string, actor: string) {
  const db = await getDb();
  const q = await db.query.quotes.findFirst({ where: eq(t.quotes.id, quoteId) });
  if (!q || q.jobId !== jobId) throw new Error("Quote not found");
  await db.update(t.quotes).set({ status: "accepted", acceptedAt: new Date(), acceptedName: `Recorded by ${actor.replace("ops:", "")}`, poNumber: po || null }).where(eq(t.quotes.id, q.id));
  await touch(jobId, { status: "ordered", customerPo: po || null, acceptedQuoteId: q.id });
  await logEvent(jobId, actor, "accepted", `Order recorded manually${po ? `, PO ${po}` : ""}.`);
  await logEvent(jobId, "system", "ordered", "Order confirmed.", true);
  if (q.shopRequestId) await awardShop(jobId, q.shopRequestId, actor);
}

const CUSTOMER_MSG: Partial<Record<JobStatus, string>> = {
  in_production: "Your parts are being cut.",
  ready: "Your parts are cut and ready to move.",
  shipped: "Your parts are on the way.",
  delivered: "Delivered. Thanks for your order.",
};

export async function setStatus(
  jobId: string,
  status: JobStatus,
  actor: string,
  extra: { carrier?: string; trackingNumber?: string; trackingUrl?: string; eta?: string; note?: string; reason?: string; notify?: boolean } = {},
) {
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const patch: Partial<typeof t.jobs.$inferInsert> = { status };
  if (status === "shipped") {
    Object.assign(patch, { carrier: extra.carrier || null, trackingNumber: extra.trackingNumber || null, trackingUrl: extra.trackingUrl || null, eta: extra.eta || null, shippedAt: new Date() });
  }
  if (status === "delivered") patch.deliveredAt = new Date();
  if (status === "lost" || status === "cancelled") patch.lostReason = extra.reason || null;
  await touch(jobId, patch);

  const detail =
    status === "shipped"
      ? [extra.carrier, extra.trackingNumber && `tracking ${extra.trackingNumber}`, extra.eta && `ETA ${extra.eta}`].filter(Boolean).join(", ")
      : extra.reason || "";
  await logEvent(jobId, actor, "status", `Status → ${status.replace("_", " ")}${detail ? ` (${detail})` : ""}${extra.note ? `. ${extra.note}` : ""}`);
  const msg = CUSTOMER_MSG[status];
  if (msg) await logEvent(jobId, "system", status, `${msg}${status === "shipped" && detail ? ` ${detail}.` : ""}`, true);

  if (msg && extra.notify !== false) {
    const origin = await baseUrl();
    await sendSafe({
      to: [full.customer.email],
      subject: `${full.job.ref}: ${customerLabel(status)}`,
      html: layout({
        heading: msg,
        intro: `Order ${esc(full.job.ref)}${full.job.customerPo ? ` (your PO ${esc(full.job.customerPo)})` : ""}.`,
        body:
          status === "shipped"
            ? table([["Carrier", esc(extra.carrier)], ["Tracking", extra.trackingUrl ? `<a href="${esc(extra.trackingUrl)}">${esc(extra.trackingNumber || "Track")}</a>` : esc(extra.trackingNumber)], ["Expected", esc(extra.eta)]])
            : extra.note ? `<p>${esc(extra.note)}</p>` : undefined,
        cta: { href: `${origin}/t/${full.job.token}`, label: "Track your order" },
      }),
      text: `${full.job.ref}: ${msg} ${origin}/t/${full.job.token}`,
    });
  }
}

export async function shopProgress(token: string, status: "in_production" | "ready", note: string) {
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.token, token) });
  if (!req || req.status !== "awarded") throw new Error("Not available");
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) });
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, req.jobId) });
  if (!job || !["ordered", "in_production", "ready"].includes(job.status)) throw new Error("Not available");
  if (status === "ready") {
    const { qcBlocker } = await import("./qc");
    const why = await qcBlocker(job.id, true);
    if (why) throw new Error(why);
  }
  await setStatus(req.jobId, status, `shop:${shop?.name}`, { note, notify: true });
  const origin = await baseUrl();
  await sendSafe({ to: team(), subject: `${job.ref}: ${shop?.name} marked ${status.replace("_", " ")}`, html: layout({ heading: `${esc(shop?.name)}: ${status === "ready" ? "parts ready" : "in production"}`, intro: esc(note), cta: { href: `${origin}/ops/jobs/${job.id}`, label: "Open job" } }), text: `${job.ref} ${status}` });
}

/* ---------------- shop directory ---------------- */

export async function upsertShop(v: Partial<typeof t.shops.$inferInsert> & { name: string; contactName: string; email: string }, id?: string) {
  const db = await getDb();
  if (id) {
    await db.update(t.shops).set(v).where(eq(t.shops.id, id));
    return id;
  }
  const nid = newId();
  await db.insert(t.shops).values({ ...v, id: nid });
  return nid;
}

/* ---------------- files for shop & ops pages ---------------- */

export async function fileLinks(files: { name: string; pathname: string; size: number }[]) {
  const origin = await baseUrl();
  return files.map((f) => ({ name: f.name, size: fmtBytes(f.size), url: teamLink(origin, f.pathname) }));
}
