import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Design, DesignFile, DesignStatus, JobStatus } from "@/db/schema";
import { teamLink } from "./files";
import { newId, newToken } from "./ids";
import { baseUrl, getJob, getPricing, logEvent, type JobFull } from "./jobs";
import { esc, layout, sendSafe, table, team } from "./mail";
import { money } from "./money";
import { site } from "./site";

/**
 * The drawing service, for RFQs that come in without a cutting file.
 * Our in-house SolidWorks designer does the drawing as a paid service; the customer pays us, we add our markup.
 *
 *   RFQ with no drawing → job "drawing", brief goes to the designer (automatically when one is set up)
 *   quote    designer prices the drawing on their page (/d/<token>)
 *   quoted   customer gets our price (designer + markup + HST) on their page (/approve/<token>) and accepts or declines
 *   accepted team invoices; on payment (or "start now") the designer is told to go
 *   drawing  designer uploads the DXF/PDF → review: team checks → customer: customer approves or asks for changes
 *   approved drawing goes onto the part; job is "new" again and goes to the shops
 *
 * At any point the customer (or the team) can upload their own DXF or PDF instead.
 * Customer and designer can message each other through us. Nobody logs in.
 */

export const OPEN: DesignStatus[] = ["quote", "quoted", "accepted", "drawing", "review", "customer"];

/* ---------- the in-house designer (Ops → Pricing page) ---------- */

export type Designer = { name: string; email: string; markupPct: number };

export async function getDesigner(): Promise<Designer> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(t.settings.key, "designer") });
  return { name: "", email: "", markupPct: 10, ...((row?.value as Partial<Designer>) ?? {}) };
}

export async function saveDesigner(v: Designer) {
  const db = await getDb();
  await db.insert(t.settings).values({ key: "designer", value: v }).onConflictDoUpdate({ target: t.settings.key, set: { value: v } });
}

/* ---------- reads ---------- */

export async function designsFor(jobId: string) {
  const db = await getDb();
  return db.query.designs.findMany({ where: eq(t.designs.jobId, jobId), orderBy: desc(t.designs.n) });
}

export async function messagesFor(jobId: string) {
  const db = await getDb();
  return db.query.designMessages.findMany({ where: eq(t.designMessages.jobId, jobId), orderBy: asc(t.designMessages.at) });
}

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

export async function designByDesignerToken(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.designerToken, token) });
  if (!d) return null;
  const full = await getJob(d.jobId);
  if (!full) return null;
  return { design: d, full, messages: await messagesFor(d.jobId) };
}

export async function designByApprovalToken(token: string, markViewed = false) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.approvalToken, token) });
  if (!d) return null;
  const full = await getJob(d.jobId);
  if (!full) return null;
  if (markViewed && d.status === "customer" && !d.viewedAt) await db.update(t.designs).set({ viewedAt: new Date() }).where(eq(t.designs.id, d.id));
  const newer = await db.query.designs.findFirst({ where: and(eq(t.designs.jobId, d.jobId), inArray(t.designs.status, OPEN)) });
  return { design: d, full, messages: await messagesFor(d.jobId), newerToken: newer && newer.id !== d.id ? newer.approvalToken : null };
}

/** Download links for a round's files, signed like every other team link. */
export async function designLinks(files: DesignFile[], prefix?: string) {
  const origin = await baseUrl();
  return files.map((f, i) => {
    const u = new URL(teamLink(origin, f.pathname));
    if (prefix) u.searchParams.set("n", `${prefix}-${i + 1}.${f.ext}`);
    return { ...f, url: u.toString() };
  });
}

/* ---------- the brief ---------- */

/** First draft of the brief, from what the customer wrote. The team can edit it before it goes. */
export function defaultBrief(full: JobFull) {
  const { job, parts, files } = full;
  const said = (job.notes ?? "").replace(/^What they need \(no drawing yet\):\n/, "").trim();
  const lines = [
    said ? `What the customer needs, in their words:\n${said}` : "",
    `Parts:\n${parts.map((p) => `${p.idx}. ${p.name}: ${p.quantity} pcs, ${[p.material, p.thickness, p.finish].filter(Boolean).join(", ")}`).join("\n")}`,
    files.length ? `Their photos and sketches are attached (${files.length}).` : "No photos or sketches were sent.",
    "Deliverable: a DXF for each part, 1:1 in mm or inches (say which), outer profile and holes only, no title block or dimensions on the cut layer. Plus a PDF with dimensions for the customer to check.",
  ];
  return lines.filter(Boolean).join("\n\n");
}

/* ---------- helpers ---------- */

const touchJob = async (jobId: string, status?: JobStatus) => {
  const db = await getDb();
  await db.update(t.jobs).set({ ...(status ? { status } : {}), updatedAt: new Date() }).where(eq(t.jobs.id, jobId));
};

const firstName = (n: string | null | undefined) => (n ?? "").split(" ")[0];
const getRound = async (where: ReturnType<typeof eq>) => (await getDb()).query.designs.findFirst({ where });

async function emailDesigner(d: Design, full: JobFull, subject: string, heading: string, intro: string, withBrief = true) {
  if (!d.designerEmail) return;
  const origin = await baseUrl();
  await sendSafe({
    to: [d.designerEmail],
    subject,
    html: layout({
      heading,
      intro: `${firstName(d.designerName) ? `Hi ${esc(firstName(d.designerName))}, ` : ""}${intro}`,
      body: withBrief ? table([["Brief", esc(d.brief)], ["Parts needed by", esc(full.job.requiredBy ?? "Flexible")]]) : undefined,
      cta: { href: `${origin}/d/${d.designerToken}`, label: "Open the job" },
      footer: `${esc(site.name)} · Customers pay ${esc(site.shortName)}; please keep pricing and payment on the platform.`,
    }),
    text: `${heading}\n\n${withBrief ? d.brief + "\n\n" : ""}${origin}/d/${d.designerToken}`,
  });
}

async function emailCustomer(full: JobFull, d: Design, subject: string, heading: string, intro: string, body?: string, label = "Open") {
  const origin = await baseUrl();
  await sendSafe({
    to: [full.customer.email],
    subject,
    html: layout({ heading, intro: `Hi ${esc(firstName(full.customer.name))}, ${intro}`, body, cta: { href: `${origin}/approve/${d.approvalToken}`, label } }),
    text: `${heading} ${origin}/approve/${d.approvalToken}`,
  });
}

async function emailTeam(jobId: string, subject: string, heading: string, intro: string, body?: string) {
  const origin = await baseUrl();
  await sendSafe({ to: team(), subject, html: layout({ heading, intro, body, cta: { href: `${origin}/ops/jobs/${jobId}`, label: "Open job" } }), text: `${heading} ${origin}/ops/jobs/${jobId}` });
}

async function newRound(full: JobFull, brief: string, actor: string, kind: "new" | "changes") {
  const db = await getDb();
  const designer = await getDesigner();
  const prev = await designsFor(full.job.id);
  const n = (prev[0]?.n ?? 0) + 1;
  // Change rounds are part of the drawing already paid for, so they skip the price step.
  const row = {
    id: newId(), jobId: full.job.id, n, brief, status: (kind === "new" ? "quote" : "drawing") as DesignStatus,
    designerName: designer.name || null, designerEmail: designer.email || null,
    designerToken: newToken(), approvalToken: newToken(), createdBy: actor,
    ...(kind === "changes" ? { startedAt: new Date() } : {}),
  };
  await db.insert(t.designs).values(row);
  const d = (await getRound(eq(t.designs.id, row.id)))!;
  if (kind === "new") await emailDesigner(d, full, `Drawing to price: ${full.job.ref}`, `Can you price a drawing for ${esc(full.job.ref)}?`, "a customer needs a part cut but has no drawing. Have a look at the brief and their photos, then enter your price and how many business days you need. You can message the customer from the job page if anything is unclear.");
  else await emailDesigner(d, full, `Changes to drawing ${full.job.ref} (version ${d.n})`, `${esc(full.job.ref)} needs changes.`, "the changes are at the bottom of the brief. Upload the new version from the job page.");
  return d;
}

/* ---------- team actions ---------- */

/** Marks a job as needing a drawing (or takes the mark off when the customer sends one after all). */
export async function setNeedsDrawing(jobId: string, needs: boolean, actor: string) {
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const db = await getDb();
  if (needs && full.job.status === "new") {
    await touchJob(jobId, "drawing");
    await logEvent(jobId, actor, "drawing", "Marked as needing a drawing.");
  }
  if (!needs && full.job.status === "drawing") {
    await db.update(t.designs).set({ status: "cancelled" }).where(and(eq(t.designs.jobId, jobId), inArray(t.designs.status, OPEN)));
    await touchJob(jobId, "new");
    await logEvent(jobId, actor, "drawing", "Drawing step skipped. The job goes straight to the shops.");
  }
}

export async function sendBrief(jobId: string, brief: string, actor: string) {
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const open = (await designsFor(jobId)).find((d) => OPEN.includes(d.status));
  if (open) throw new Error("A drawing is already in progress for this job.");
  const d = await newRound(full, brief, actor, "new");
  if (full.job.status !== "drawing") await touchJob(jobId, "drawing");
  else await touchJob(jobId);
  await logEvent(jobId, actor, "brief", `Brief sent to ${d.designerName || d.designerEmail || "the designer"} to price.`);
  if (d.n === 1) await logEvent(jobId, "system", "drawing", "Your request is with our SolidWorks designer, who will price the drawing.", true);
  return d;
}

/** Straight after an RFQ with no drawing: the brief goes to the designer by itself when one is set up. */
export async function autoBrief(jobId: string) {
  const designer = await getDesigner();
  if (!designer.email) return;
  const full = await getJob(jobId);
  if (!full || full.job.status !== "drawing") return;
  await sendBrief(jobId, defaultBrief(full), "system");
}

export async function startDrawing(designId: string, paid: boolean, actor: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.id, designId));
  if (!d || d.status !== "accepted") throw new Error("This drawing isn't waiting to start.");
  await db.update(t.designs).set({ status: "drawing", startedAt: new Date(), ...(paid ? { paidAt: new Date() } : {}) }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, actor, "drawing_start", `Designer told to start${paid ? " (paid)" : " (invoice to follow)"}.`);
  await logEvent(d.jobId, "system", "drawing_start", `Our designer has started your drawing${d.leadDays ? `: about ${d.leadDays} business day${d.leadDays === 1 ? "" : "s"}` : ""}.`, true);
  await touchJob(d.jobId);
  await emailDesigner(d, full, `Go ahead: ${full.job.ref}`, `Go ahead with ${esc(full.job.ref)}.`, `the customer accepted your price of ${money(d.designerCents ?? 0)}${d.leadDays ? ` and ${d.leadDays} business days` : ""}. Upload the DXF and a PDF from the job page when it's done.`, false);
}

export async function markDrawingPaid(designId: string, actor: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.id, designId));
  if (!d || d.paidAt) return;
  await db.update(t.designs).set({ paidAt: new Date() }).where(eq(t.designs.id, d.id));
  await logEvent(d.jobId, actor, "drawing_paid", `Drawing payment received: ${money((d.priceCents ?? 0) + (d.taxCents ?? 0))}.`);
}

export async function sendDrawingToCustomer(designId: string, note: string, actor: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.id, designId));
  if (!d || d.status !== "review") throw new Error("This drawing isn't waiting for a check.");
  await db.update(t.designs).set({ status: "customer", teamNote: note || null, toCustomerAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, actor, "drawing_sent", `Drawing version ${d.n} sent to the customer to approve.`);
  await logEvent(d.jobId, "system", "drawing_ready", "Your drawing is ready to check.", true);
  await touchJob(d.jobId);
  await emailCustomer(full, d, `Please check your drawing (${full.job.ref})`, "Your drawing is ready to check.",
    `your drawing for ${esc(full.job.ref)} is done. Please check the size, holes and shape. Once you approve it, you'll have one firm quote for the cutting in ${esc(site.quoteTurnaround)}.`,
    note ? `<p style="margin:0">${esc(note)}</p>` : undefined, "Check and approve");
}

export async function sendDrawingBack(designId: string, note: string, actor: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.id, designId));
  if (!d || d.status !== "review") throw new Error("This drawing isn't waiting for a check.");
  await db.update(t.designs).set({ status: "redo", teamNote: note, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  const next = await newRound(full, `${d.brief}\n\nChanges needed after version ${d.n} (from our team):\n${note}`, actor, "changes");
  await carryPrice(d, next.id);
  await logEvent(d.jobId, actor, "drawing_redo", `Drawing version ${d.n} sent back to the designer: ${note}`);
  await touchJob(d.jobId);
  return next;
}

/** Change rounds keep the price, acceptance and payment of the round they came from. */
async function carryPrice(from: Design, toId: string) {
  const db = await getDb();
  await db.update(t.designs).set({
    designerCents: from.designerCents, priceCents: from.priceCents, taxCents: from.taxCents, leadDays: from.leadDays,
    quotedAt: from.quotedAt, acceptedAt: from.acceptedAt, acceptedName: from.acceptedName, paidAt: from.paidAt,
  }).where(eq(t.designs.id, toId));
}

/* ---------- designer actions ---------- */

export async function submitDrawingQuote(token: string, v: { designerCents: number; leadDays: number; note: string }) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.designerToken, token));
  if (!d || d.status !== "quote") throw new Error("This job isn't waiting for a price.");
  const [designer, pricing] = await Promise.all([getDesigner(), getPricing()]);
  const priceCents = Math.ceil((v.designerCents * (1 + designer.markupPct / 100)) / 100) * 100; // our price, rounded up to the dollar
  const taxCents = Math.round((priceCents * pricing.taxPct) / 100);
  await db.update(t.designs).set({ status: "quoted", designerCents: v.designerCents, priceCents, taxCents, leadDays: v.leadDays, quoteNote: v.note || null, quotedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, `designer:${d.designerName || "designer"}`, "drawing_price", `Designer priced the drawing at ${money(v.designerCents)}, ${v.leadDays} business days. Customer price ${money(priceCents)} + tax.`);
  await logEvent(d.jobId, "system", "drawing_quote", `Price for your drawing: ${money(priceCents + taxCents)} including tax.`, true);
  await touchJob(d.jobId);
  await emailCustomer(full, d, `Price for your drawing (${full.job.ref})`, "Here's the price for your drawing.",
    `our SolidWorks designer has looked at what you sent for ${esc(full.job.ref)}. Once you accept, we'll send an invoice. The designer starts when it's paid, and you check and approve the drawing before anything is cut.`,
    table([["Drawing", money(priceCents)], [`HST ${pricing.taxPct}%`, money(taxCents)], ["Total", money(priceCents + taxCents)], ["Time to draw", `${v.leadDays} business day${v.leadDays === 1 ? "" : "s"} after payment`], ["Note", esc(v.note)]]),
    "Review and accept");
  await emailTeam(d.jobId, `${full.job.ref}: drawing priced at ${money(priceCents)}`, `Drawing for ${esc(full.job.ref)} is priced.`, `Designer ${money(v.designerCents)}, customer ${money(priceCents)} + tax. The customer has it now.`);
}

export async function submitDrawing(token: string, files: DesignFile[], note: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.designerToken, token));
  if (!d || d.status !== "drawing") throw new Error("This job isn't waiting for a drawing. Check your email for the latest link.");
  if (!files.length) throw new Error("Please add the drawing.");
  await db.update(t.designs).set({ files, designerNote: note || null, drawnAt: new Date(), status: "review" }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, `designer:${d.designerName || "designer"}`, "drawn", `Drawing version ${d.n} uploaded: ${files.map((f) => f.name).join(", ")}.`);
  await touchJob(d.jobId);
  await emailTeam(d.jobId, `${full.job.ref}: drawing ready to check`, `Drawing for ${esc(full.job.ref)} is in.`, "Check it, then send it to the customer to approve.", table([["Files", esc(files.map((f) => f.name).join("\n"))], ["Designer note", esc(note)]]));
}

/* ---------- customer actions ---------- */

export async function acceptDrawingQuote(token: string, name: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.approvalToken, token));
  if (!d || d.status !== "quoted") throw new Error("This price can no longer be accepted.");
  await db.update(t.designs).set({ status: "accepted", acceptedAt: new Date(), acceptedName: name }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  const total = (d.priceCents ?? 0) + (d.taxCents ?? 0);
  await logEvent(d.jobId, "customer", "drawing_accepted", `Drawing price accepted by ${name}: ${money(total)}. We'll send an invoice.`, true);
  await touchJob(d.jobId);
  await emailTeam(d.jobId, `${full.job.ref}: drawing accepted, send the invoice (${money(total)})`, `${esc(full.customer.company)} accepted the drawing price.`,
    `Invoice ${esc(full.customer.company)} for ${money(total)} incl. tax. When it's paid, press "Payment received" on the job so the designer starts.`,
    table([["Drawing", money(d.priceCents ?? 0)], ["Tax", money(d.taxCents ?? 0)], ["Designer gets", money(d.designerCents ?? 0)], ["Our margin", money((d.priceCents ?? 0) - (d.designerCents ?? 0))]]));
  await emailCustomer(full, d, `Drawing booked (${full.job.ref})`, "Thanks, your drawing is booked.", `we'll email an invoice for ${money(total)}. The designer starts as soon as it's paid.`, undefined, "See your drawing page");
}

export async function declineDrawingQuote(token: string, reason: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.approvalToken, token));
  if (!d || d.status !== "quoted") return;
  await db.update(t.designs).set({ status: "declined", customerComment: reason || null, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, "customer", "drawing_declined", `Customer declined the drawing price${reason ? `: ${reason}` : "."}`);
  await touchJob(d.jobId);
  await emailTeam(d.jobId, `${full.job.ref}: drawing price declined`, `${esc(full.customer.company)} declined the drawing price.`, esc(reason || "No reason given."));
}

export async function approveDrawing(token: string, name: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.approvalToken, token));
  if (!d || d.status !== "customer") throw new Error("This drawing can no longer be approved.");
  await db.update(t.designs).set({ status: "approved", approvedName: name, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await attachToJob(full, d.files);
  if (full.job.status === "drawing") await touchJob(d.jobId, "new");
  await logEvent(d.jobId, "customer", "drawing_approved", `Drawing approved by ${name}. Next, we get it priced.`, true);
  await emailTeam(d.jobId, `${full.job.ref}: drawing approved, send it to a shop`, `${esc(full.customer.company)} approved the drawing.`, `${esc(name)} approved version ${d.n}. The drawing is on the part now, so the job is ready for a shop price.`);
  const origin = await baseUrl();
  await sendSafe({
    to: [full.customer.email],
    subject: `Drawing approved (${full.job.ref})`,
    html: layout({ heading: "Thanks, drawing approved.", intro: `We're getting ${esc(full.job.ref)} priced now. You'll have one firm quote from us in ${esc(site.quoteTurnaround)}.`, cta: { href: `${origin}/t/${full.job.token}`, label: "Track this request" } }),
    text: `Drawing approved for ${full.job.ref}. Track it: ${origin}/t/${full.job.token}`,
  });
}

export async function requestDrawingChanges(token: string, comment: string) {
  const db = await getDb();
  const d = await getRound(eq(t.designs.approvalToken, token));
  if (!d || d.status !== "customer") throw new Error("This drawing can no longer be changed.");
  await db.update(t.designs).set({ status: "changes", customerComment: comment, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  const next = await newRound(full, `${d.brief}\n\nChanges the customer asked for after version ${d.n}:\n${comment}`, "customer", "changes");
  await carryPrice(d, next.id);
  await logEvent(d.jobId, "customer", "drawing_changes", `Changes asked for: ${comment}`, true);
  await touchJob(d.jobId);
  await emailTeam(d.jobId, `${full.job.ref}: customer wants changes to the drawing`, `${esc(full.customer.company)} asked for changes.`, "The designer has the changes as a new version.", table([["Changes", esc(comment)]]));
}

/* ---------- the customer's (or team's) own drawing ---------- */

/** DXFs go onto the parts that have none, in order; every file is added to the job. */
async function attachToJob(full: JobFull, files: DesignFile[]) {
  const db = await getDb();
  const rows = files.map((f) => ({ id: newId(), jobId: full.job.id, name: f.name, pathname: f.pathname, size: f.size, ext: f.ext, dxf: f.dxf }));
  if (rows.length) await db.insert(t.files).values(rows);
  const open = full.parts.filter((p) => !p.fileId);
  const cuttable = rows.filter((r) => r.dxf);
  for (let i = 0; i < Math.min(open.length, cuttable.length); i++) {
    await db.update(t.parts).set({ fileId: cuttable[i].id }).where(eq(t.parts.id, open[i].id));
  }
}

/** A drawing uploaded straight onto the job: the drawing step ends and the job goes to the shops. */
export async function uploadOwnDrawing(jobId: string, files: DesignFile[], actor: string) {
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  if (full.job.status !== "drawing") throw new Error("This request already has its drawing.");
  if (!files.length) throw new Error("Please add the drawing.");
  const db = await getDb();
  const open = (await designsFor(jobId)).filter((d) => OPEN.includes(d.status));
  await db.update(t.designs).set({ status: "cancelled" }).where(and(eq(t.designs.jobId, jobId), inArray(t.designs.status, OPEN)));
  await attachToJob(full, files);
  await touchJob(jobId, "new");
  const who = actor === "customer" ? "The customer" : actor.replace(/^ops:/, "");
  await logEvent(jobId, actor, "drawing_uploaded", `${who} uploaded the drawing: ${files.map((f) => f.name).join(", ")}.`, actor === "customer");
  const paidFor = open.find((d) => d.acceptedAt);
  if (actor === "customer") {
    await emailTeam(jobId, `${full.job.ref}: customer sent their own drawing`, `${esc(full.customer.company)} uploaded a drawing.`,
      `The drawing step is closed and the job is ready for a shop price.${paidFor ? ` They had accepted the drawing price (${money((paidFor.priceCents ?? 0) + (paidFor.taxCents ?? 0))}); sort out the invoice with them and tell the designer.` : ""}`);
  }
  for (const d of open) {
    if (d.designerEmail) {
      await sendSafe({ to: [d.designerEmail], subject: `${full.job.ref}: drawing no longer needed`, html: layout({ heading: `${esc(full.job.ref)} doesn't need a drawing now.`, intro: "The customer has supplied their own drawing, so please stop any work on it. The team will be in touch about time already spent." }), text: `${full.job.ref}: drawing no longer needed.` });
    }
  }
}

/* ---------- messages between customer and designer ---------- */

export async function postDesignMessage(jobId: string, author: "customer" | "designer" | `team:${string}`, text: string) {
  const db = await getDb();
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  await db.insert(t.designMessages).values({ id: newId(), jobId, author, text });
  const round = (await designsFor(jobId))[0];
  const origin = await baseUrl();
  const from = author === "customer" ? full.customer.company : author === "designer" ? "Our designer" : site.shortName;
  const html = (href: string) => layout({ heading: `New message about ${esc(full.job.ref)}`, intro: `From ${esc(from)}:`, body: `<p style="margin:0;white-space:pre-wrap">${esc(text)}</p>`, cta: { href, label: "Reply" } });
  if (author !== "designer" && round?.designerEmail && round.status !== "cancelled") {
    await sendSafe({ to: [round.designerEmail], subject: `Message about ${full.job.ref}`, html: html(`${origin}/d/${round.designerToken}`), text: `${from}: ${text}\n\nReply: ${origin}/d/${round.designerToken}` });
  }
  if (author !== "customer" && round) {
    await sendSafe({ to: [full.customer.email], subject: `Message about your drawing (${full.job.ref})`, html: html(`${origin}/approve/${round.approvalToken}`), text: `${from}: ${text}\n\nReply: ${origin}/approve/${round.approvalToken}` });
  }
  await sendSafe({ to: team(), subject: `${full.job.ref}: message from ${from}`, html: layout({ heading: `${esc(from)} wrote about ${esc(full.job.ref)}`, body: `<p style="margin:0;white-space:pre-wrap">${esc(text)}</p>`, cta: { href: `${origin}/ops/jobs/${jobId}`, label: "Open job" } }), text });
  await touchJob(jobId);
}

/** Rounds for a job, oldest first, for the PDF and timeline views. */
export async function roundsAsc(jobId: string) {
  const db = await getDb();
  return db.query.designs.findMany({ where: eq(t.designs.jobId, jobId), orderBy: asc(t.designs.n) });
}
