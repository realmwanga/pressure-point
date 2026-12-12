import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Design, DesignFile, JobStatus } from "@/db/schema";
import { teamLink } from "./files";
import { newId, newToken } from "./ids";
import { baseUrl, getJob, logEvent, type JobFull } from "./jobs";
import { esc, layout, sendSafe, table, team } from "./mail";
import { site } from "./site";

/**
 * Drawings for RFQs that come in without one.
 *
 *   RFQ with no drawing → job status "drawing"
 *   team sends a brief  → designer gets an email with a private page (/d/<token>), uploads the drawing
 *   team checks it      → sends it to the customer (/approve/<token>) or back to the designer
 *   customer approves   → drawing is attached to the job's part, job goes to "new" and on to the shops
 *   customer asks for changes → a new round goes to the designer automatically
 *
 * Nobody logs in: the designer and the customer each have their own link, per round.
 */

/* ---------- the in-house designer (Ops → Pricing page) ---------- */

export type Designer = { name: string; email: string };

export async function getDesigner(): Promise<Designer> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(t.settings.key, "designer") });
  return { name: "", email: "", ...((row?.value as Partial<Designer>) ?? {}) };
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

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

export async function designByDesignerToken(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.designerToken, token) });
  if (!d) return null;
  const full = await getJob(d.jobId);
  if (!full) return null;
  return { design: d, full };
}

export async function designByApprovalToken(token: string, markViewed = false, any = false) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.approvalToken, token) });
  if (!d || (!any && (d.status === "drawing" || d.status === "review" || d.status === "redo"))) return null;
  const full = await getJob(d.jobId);
  if (!full) return null;
  if (markViewed && d.status === "customer" && !d.viewedAt) await db.update(t.designs).set({ viewedAt: new Date() }).where(eq(t.designs.id, d.id));
  const newer = await db.query.designs.findFirst({ where: and(eq(t.designs.jobId, d.jobId), eq(t.designs.status, "customer")) });
  return { design: d, full, newerToken: newer && newer.id !== d.id ? newer.approvalToken : null };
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

/** First draft of the brief, from what the customer wrote. The team edits it before it goes. */
export function defaultBrief(full: JobFull) {
  const { job, parts, files } = full;
  const said = (job.notes ?? "").replace(/^What they need \(no drawing yet\):\n/, "").trim();
  const lines = [
    said ? `What the customer needs, in their words:\n${said}` : "",
    `Parts:\n${parts.map((p) => `${p.idx}. ${p.name}: ${p.quantity} pcs, ${[p.material, p.thickness, p.finish].filter(Boolean).join(", ")}`).join("\n")}`,
    files.length ? `Their photos and sketches are attached below (${files.length}).` : "No photos or sketches were sent.",
    "Please send back: a DXF for each part, 1:1 in mm or inches (say which), outer profile and holes only, no title block or dimensions on the cut layer. A PDF with dimensions helps the customer check it.",
  ];
  return lines.filter(Boolean).join("\n\n");
}

/* ---------- emails ---------- */

async function emailDesigner(d: Design, full: JobFull, kind: "new" | "changes") {
  if (!d.designerEmail) return;
  const origin = await baseUrl();
  const first = (d.designerName ?? "").split(" ")[0];
  await sendSafe({
    to: [d.designerEmail],
    subject: kind === "new" ? `Drawing needed: ${full.job.ref}` : `Changes to drawing ${full.job.ref} (round ${d.n})`,
    html: layout({
      heading: kind === "new" ? `Can you draw ${esc(full.job.ref)}?` : `${esc(full.job.ref)} needs changes.`,
      intro: `${first ? `Hi ${esc(first)}, ` : ""}${kind === "new" ? "a customer needs a part cut but has no drawing yet." : "here is round " + d.n + " of the drawing."} Everything is on the job page, and you upload the drawing there.`,
      body: table([["Brief", esc(d.brief)], ["Needed by", esc(full.job.requiredBy ?? "Flexible")]]),
      cta: { href: `${origin}/d/${d.designerToken}`, label: "Open the brief" },
      footer: `${esc(site.name)} · Please keep customer details private.`,
    }),
    text: `Drawing needed for ${full.job.ref}.\n\n${d.brief}\n\nUpload here: ${origin}/d/${d.designerToken}`,
  });
}

async function newRound(full: JobFull, brief: string, actor: string, kind: "new" | "changes") {
  const db = await getDb();
  const designer = await getDesigner();
  const prev = await designsFor(full.job.id);
  const n = (prev[0]?.n ?? 0) + 1;
  const row = {
    id: newId(), jobId: full.job.id, n, brief, status: "drawing" as const,
    designerName: designer.name || null, designerEmail: designer.email || null,
    designerToken: newToken(), approvalToken: newToken(), createdBy: actor,
  };
  await db.insert(t.designs).values(row);
  const d = (await db.query.designs.findFirst({ where: eq(t.designs.id, row.id) }))!;
  await emailDesigner(d, full, kind);
  return d;
}

const touchJob = async (jobId: string, status?: JobStatus) => {
  const db = await getDb();
  await db.update(t.jobs).set({ ...(status ? { status } : {}), updatedAt: new Date() }).where(eq(t.jobs.id, jobId));
};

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
    await db.update(t.designs).set({ status: "cancelled" }).where(and(eq(t.designs.jobId, jobId), inArray(t.designs.status, ["drawing", "review", "customer"])));
    await touchJob(jobId, "new");
    await logEvent(jobId, actor, "drawing", "Drawing step skipped. The job goes straight to the shops.");
  }
}

export async function sendBrief(jobId: string, brief: string, actor: string) {
  const full = await getJob(jobId);
  if (!full) throw new Error("Job not found");
  const open = (await designsFor(jobId)).find((d) => ["drawing", "review", "customer"].includes(d.status));
  if (open) throw new Error("A drawing is already in progress for this job.");
  const d = await newRound(full, brief, actor, "new");
  if (full.job.status !== "drawing") await touchJob(jobId, "drawing");
  else await touchJob(jobId);
  await logEvent(jobId, actor, "brief", `Brief sent to ${d.designerName || d.designerEmail || "the designer"} (round ${d.n}).`);
  if (d.n === 1) await logEvent(jobId, "system", "drawing", "We're drawing your part. You'll get it to check before anything is cut.", true);
  return d;
}

export async function submitDrawing(token: string, files: DesignFile[], note: string) {
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.designerToken, token) });
  if (!d || d.status !== "drawing") throw new Error("This brief is closed. Ask the team for a new link.");
  if (!files.length) throw new Error("Please add the drawing.");
  await db.update(t.designs).set({ files, designerNote: note || null, drawnAt: new Date(), status: "review" }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, `designer:${d.designerName || "designer"}`, "drawn", `Drawing round ${d.n} uploaded: ${files.map((f) => f.name).join(", ")}.`);
  await touchJob(d.jobId);
  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    subject: `${full.job.ref}: drawing ready to check`,
    html: layout({ heading: `Drawing for ${esc(full.job.ref)} is in.`, intro: "Check it, then send it to the customer to approve.", body: table([["Files", esc(files.map((f) => f.name).join("\n"))], ["Designer note", esc(note)]]), cta: { href: `${origin}/ops/jobs/${d.jobId}`, label: "Check the drawing" } }),
    text: `Drawing for ${full.job.ref} is in. ${origin}/ops/jobs/${d.jobId}`,
  });
}

export async function sendDrawingToCustomer(designId: string, note: string, actor: string) {
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.id, designId) });
  if (!d || d.status !== "review") throw new Error("This drawing isn't waiting for a check.");
  await db.update(t.designs).set({ status: "customer", teamNote: note || null, toCustomerAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await logEvent(d.jobId, actor, "drawing_sent", `Drawing round ${d.n} sent to the customer to approve.`);
  await logEvent(d.jobId, "system", "drawing_ready", "Your drawing is ready to check.", true);
  await touchJob(d.jobId);
  const origin = await baseUrl();
  await sendSafe({
    to: [full.customer.email],
    subject: `Please check your drawing (${full.job.ref})`,
    html: layout({
      heading: "Your drawing is ready to check.",
      intro: `Hi ${esc(full.customer.name.split(" ")[0])}, we've drawn your part for ${esc(full.job.ref)}. Please check the size, holes and shape. Once you approve it, you'll have one firm quote from us in ${esc(site.quoteTurnaround)}.`,
      body: note ? `<p style="margin:0">${esc(note)}</p>` : undefined,
      cta: { href: `${origin}/approve/${d.approvalToken}`, label: "Check and approve" },
    }),
    text: `Your drawing for ${full.job.ref} is ready to check: ${origin}/approve/${d.approvalToken}`,
  });
}

export async function sendDrawingBack(designId: string, note: string, actor: string) {
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.id, designId) });
  if (!d || d.status !== "review") throw new Error("This drawing isn't waiting for a check.");
  await db.update(t.designs).set({ status: "redo", teamNote: note, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  const next = await newRound(full, `${d.brief}\n\nChanges needed after round ${d.n} (from our team):\n${note}`, actor, "changes");
  await logEvent(d.jobId, actor, "drawing_redo", `Drawing round ${d.n} sent back to the designer: ${note}`);
  await touchJob(d.jobId);
  return next;
}

/* ---------- customer actions ---------- */

export async function approveDrawing(token: string, name: string) {
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.approvalToken, token) });
  if (!d || d.status !== "customer") throw new Error("This drawing can no longer be approved.");
  await db.update(t.designs).set({ status: "approved", approvedName: name, decidedAt: new Date() }).where(eq(t.designs.id, d.id));

  // The approved drawing becomes the job's file: DXFs go onto the parts that have none, in order.
  const full = (await getJob(d.jobId))!;
  const rows = d.files.map((f) => ({ id: newId(), jobId: d.jobId, name: f.name, pathname: f.pathname, size: f.size, ext: f.ext, dxf: f.dxf }));
  if (rows.length) await db.insert(t.files).values(rows);
  const open = full.parts.filter((p) => !p.fileId);
  const cuttable = rows.filter((r) => r.dxf);
  for (let i = 0; i < Math.min(open.length, cuttable.length); i++) {
    await db.update(t.parts).set({ fileId: cuttable[i].id }).where(eq(t.parts.id, open[i].id));
  }
  if (full.job.status === "drawing") await touchJob(d.jobId, "new");
  await logEvent(d.jobId, "customer", "drawing_approved", `Drawing approved by ${name}. Next, we get it priced.`, true);

  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    subject: `${full.job.ref}: drawing approved, send it to a shop`,
    html: layout({ heading: `${esc(full.customer.company)} approved the drawing.`, intro: `${esc(name)} approved round ${d.n}. The drawing is on the part now, so the job is ready for a shop price.`, cta: { href: `${origin}/ops/jobs/${d.jobId}`, label: "Send to a shop" } }),
    text: `${full.job.ref}: drawing approved by ${name}. ${origin}/ops/jobs/${d.jobId}`,
  });
  await sendSafe({
    to: [full.customer.email],
    subject: `Drawing approved (${full.job.ref})`,
    html: layout({ heading: "Thanks, drawing approved.", intro: `We're getting ${esc(full.job.ref)} priced now. You'll have one firm quote from us in ${esc(site.quoteTurnaround)}.`, cta: { href: `${origin}/t/${full.job.token}`, label: "Track this request" } }),
    text: `Drawing approved for ${full.job.ref}. Track it: ${origin}/t/${full.job.token}`,
  });
}

export async function requestDrawingChanges(token: string, comment: string) {
  const db = await getDb();
  const d = await db.query.designs.findFirst({ where: eq(t.designs.approvalToken, token) });
  if (!d || d.status !== "customer") throw new Error("This drawing can no longer be changed.");
  await db.update(t.designs).set({ status: "changes", customerComment: comment, decidedAt: new Date() }).where(eq(t.designs.id, d.id));
  const full = (await getJob(d.jobId))!;
  await newRound(full, `${d.brief}\n\nChanges the customer asked for after round ${d.n}:\n${comment}`, "customer", "changes");
  await logEvent(d.jobId, "customer", "drawing_changes", `Changes asked for: ${comment}`, true);
  await touchJob(d.jobId);
  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    subject: `${full.job.ref}: customer wants changes to the drawing`,
    html: layout({ heading: `${esc(full.customer.company)} asked for changes.`, intro: "The designer has been sent the changes as a new round.", body: table([["Changes", esc(comment)]]), cta: { href: `${origin}/ops/jobs/${d.jobId}`, label: "Open job" } }),
    text: `${full.job.ref}: changes asked for: ${comment}`,
  });
}

/** Rounds for a job, oldest first, for the PDF and timeline views. */
export async function roundsAsc(jobId: string) {
  const db = await getDb();
  return db.query.designs.findMany({ where: eq(t.designs.jobId, jobId), orderBy: asc(t.designs.n) });
}
