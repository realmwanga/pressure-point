"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { checkLogin, currentUser, endSession, requireOps, startSession } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { getPricing } from "@/lib/jobs";
import {
  awardShop, declineShopRequest, getJob, logEvent, markOrderedManually, recordShopQuote, requestShopQuotes,
  saveQuote, savePricing, sendQuote, setStatus, upsertShop, withdrawShopRequest, type QuoteDraft,
} from "@/lib/jobs";
import { getDb, schema as t } from "@/db";
import { eq } from "drizzle-orm";
import { toCents } from "@/lib/money";
import { approveShop, deleteShop, setShopStatus } from "@/lib/shops";
import type { JobStatus, ShopStatus } from "@/db/schema";
import { markDrawingPaid, postDesignMessage, saveDesigner, sendBrief, sendDrawingBack, sendDrawingToCustomer, setNeedsDrawing, startDrawing } from "@/lib/designs";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const actor = (u: string) => `ops:${u}`;

/* ---------- session ---------- */

export async function loginAction(_: unknown, fd: FormData) {
  const email = str(fd, "email"), password = str(fd, "password");
  if (!checkLogin(email, password)) {
    await logActivity("someone", "team", "login_failed", `Failed sign-in attempt for ${email.slice(0, 120) || "(no email)"}`);
    return { error: "That email and password don't match." };
  }
  await startSession(email);
  await logActivity(actor(email.trim().toLowerCase()), "team", "login", "Signed in to the CRM");
  redirect(str(fd, "next").startsWith("/ops") ? str(fd, "next") : "/ops");
}

export async function logoutAction() {
  const u = await currentUser();
  if (u) await logActivity(actor(u), "team", "logout", "Signed out");
  await endSession();
  redirect("/ops/login");
}

/* ---------- shop quoting ---------- */

export async function requestQuotesAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const shopIds = fd.getAll("shop").map(String).filter(Boolean);
  if (!shopIds.length) return;
  await requestShopQuotes(jobId, shopIds, str(fd, "message"), str(fd, "respondBy"), actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function enterShopQuoteAction(jobId: string, requestId: string, fd: FormData) {
  const u = await requireOps();
  const full = await getJob(jobId);
  if (!full || !full.requests.some((r) => r.r.id === requestId)) throw new Error("Not found");
  const total = toCents(str(fd, "total"));
  if (!Number.isFinite(total) || total <= 0) return;
  await recordShopQuote(requestId, { totalCents: total, leadDays: Number(str(fd, "lead")) || 0, notes: str(fd, "notes") }, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function shopRequestAction(jobId: string, requestId: string, fd: FormData) {
  const u = await requireOps();
  const op = str(fd, "op");
  if (op === "decline") await declineShopRequest(requestId, str(fd, "reason"), actor(u));
  if (op === "withdraw") await withdrawShopRequest(requestId, actor(u));
  if (op === "award") await awardShop(jobId, requestId, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

/* ---------- customer quote ---------- */

const draftSchema = z.object({
  shopRequestId: z.string().nullable(),
  markupPct: z.number().min(0).max(500),
  lines: z.array(z.object({
    partId: z.string().nullable(), label: z.string().max(200), qty: z.number().int().min(1),
    unitCostCents: z.number().int().min(0), overrideUnitCents: z.number().int().min(0).nullable(),
  })).min(1),
  extraCostCents: z.number().int().min(0),
  deliveryCostCents: z.number().int().min(0),
  deliveryCents: z.number().int().min(0),
  leadDays: z.number().int().min(0).nullable(),
  validDays: z.number().int().min(1).max(90),
  note: z.string().max(2000),
});

export async function saveQuoteAction(jobId: string, draft: QuoteDraft, send: boolean) {
  const u = await requireOps();
  const d = draftSchema.parse(draft);
  await saveQuote(jobId, d, actor(u), send);
  revalidatePath(`/ops/jobs/${jobId}`);
  return { ok: true };
}

export async function resendQuoteAction(jobId: string, quoteId: string) {
  const u = await requireOps();
  await sendQuote(quoteId, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

/* ---------- order & production ---------- */

export async function recordOrderAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  await markOrderedManually(jobId, str(fd, "quoteId"), str(fd, "po"), actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

const STATUSES: JobStatus[] = ["new", "quoting", "quoted", "ordered", "in_production", "ready", "shipped", "delivered", "lost", "cancelled"];

export async function statusAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const status = str(fd, "status") as JobStatus;
  if (!STATUSES.includes(status)) throw new Error("Bad status");
  if (status === "ready" || status === "shipped") {
    const { qcBlocker } = await import("@/lib/qc");
    const why = await qcBlocker(jobId, false);
    if (why) throw new Error(why);
  }
  await setStatus(jobId, status, actor(u), {
    carrier: str(fd, "carrier"), trackingNumber: str(fd, "trackingNumber"), trackingUrl: str(fd, "trackingUrl"),
    eta: str(fd, "eta"), note: str(fd, "note"), reason: str(fd, "reason"), notify: fd.get("notify") === "on",
  });
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function noteAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const msg = str(fd, "message");
  if (!msg) return;
  await logEvent(jobId, actor(u), "note", msg, fd.get("customer") === "on");
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function internalNotesAction(jobId: string, fd: FormData) {
  await requireOps();
  const db = await getDb();
  await db.update(t.jobs).set({ internalNotes: str(fd, "internalNotes") || null }).where(eq(t.jobs.id, jobId));
  revalidatePath(`/ops/jobs/${jobId}`);
}

/* ---------- shops ---------- */

export async function saveShopAction(id: string | null, fd: FormData) {
  const u = await requireOps();
  const list = (k: string) => str(fd, k).split(",").map((s) => s.trim()).filter(Boolean);
  const v = {
    name: str(fd, "name"), contactName: str(fd, "contactName"), email: str(fd, "email").toLowerCase(),
    phone: str(fd, "phone") || null, city: str(fd, "city") || null, website: str(fd, "website") || null,
    equipment: str(fd, "equipment") || null, materials: list("materials"), envelope: str(fd, "envelope") || null,
    certifications: list("certifications"), capacity: str(fd, "capacity") || null, leadTime: str(fd, "leadTime") || null,
    internalNotes: str(fd, "internalNotes") || null, rating: str(fd, "rating") || null,
    status: (["applied", "approved", "paused", "declined"].includes(str(fd, "status")) ? str(fd, "status") : "applied") as ShopStatus,
    processes: fd.getAll("processes").map(String),
  };
  if (!v.name || !v.contactName || !v.email) throw new Error("Name, contact and email are required");
  const sid = await upsertShop(v, id ?? undefined);
  await logActivity(actor(u), "shop", id ? "shop_edit" : "shop_add", `${id ? "Edited" : "Added"} shop ${v.name} (${v.status})`, `/ops/shops/${sid}`);
  revalidatePath("/ops/shops");
  redirect(`/ops/shops/${sid}`);
}

export async function approveShopAction(id: string) {
  const u = await requireOps();
  const r = await approveShop(id, actor(u));
  await logActivity(actor(u), "shop", "shop_approve", `Approved ${r.name} and sent the welcome email`, `/ops/shops/${id}`);
  revalidatePath("/ops/shops");
  redirect(`/ops/shops/${id}?approved=1`);
}

export async function shopStatusAction(id: string, fd: FormData) {
  const u = await requireOps();
  const st = str(fd, "status");
  if (st === "paused" || st === "declined" || st === "applied") {
    const name = await setShopStatus(id, st);
    await logActivity(actor(u), "shop", "shop_status", `Set ${name ?? "a shop"} to ${st === "applied" ? "waiting for approval" : st}`, `/ops/shops/${id}`);
  }
  revalidatePath("/ops/shops");
  revalidatePath(`/ops/shops/${id}`);
}

export async function deleteShopAction(id: string) {
  const u = await requireOps();
  const r = await deleteShop(id);
  if (!r.ok) redirect(`/ops/shops/${id}?err=${encodeURIComponent(r.error)}`);
  await logActivity(actor(u), "shop", "shop_delete", `Deleted shop ${r.name}`, "/ops/shops");
  revalidatePath("/ops/shops");
  redirect("/ops/shops");
}

/* ---------- settings ---------- */

export async function savePricingAction(fd: FormData) {
  const u = await requireOps();
  const n = (k: string) => Number(str(fd, k));
  const before = await getPricing();
  const next = {
    markupPct: n("markupPct"), minMarginCents: toCents(str(fd, "minMargin")), minOrderCents: toCents(str(fd, "minOrder")),
    priceStepCents: toCents(str(fd, "priceStep")), taxPct: n("taxPct"), quoteValidDays: n("quoteValidDays"),
    bufferDays: n("bufferDays"), defaultDeliveryCents: toCents(str(fd, "defaultDelivery")),
  };
  await savePricing(next);
  const label: Record<keyof typeof next, [string, (x: number) => string]> = {
    markupPct: ["markup", (x) => `${x}%`], minMarginCents: ["min margin", (x) => `$${x / 100}`], minOrderCents: ["min order", (x) => `$${x / 100}`],
    priceStepCents: ["round to", (x) => `$${x / 100}`], taxPct: ["HST", (x) => `${x}%`], quoteValidDays: ["quote valid", (x) => `${x} days`],
    bufferDays: ["buffer", (x) => `${x} days`], defaultDeliveryCents: ["delivery", (x) => `$${x / 100}`],
  };
  const changed = (Object.keys(label) as (keyof typeof next)[]).filter((k) => before[k] !== next[k])
    .map((k) => `${label[k][0]} ${label[k][1](before[k])} → ${label[k][1](next[k])}`);
  if (changed.length) await logActivity(actor(u), "settings", "pricing", `Changed pricing: ${changed.join(", ")}`, "/ops/settings");
  revalidatePath("/ops/settings");
}

/* ---------- drawings for RFQs without one ---------- */

export async function needsDrawingAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  await setNeedsDrawing(jobId, str(fd, "needs") === "yes", actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function sendBriefAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const brief = str(fd, "brief").slice(0, 8000);
  if (brief.length < 10) return;
  await sendBrief(jobId, brief, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function reviewDrawingAction(jobId: string, designId: string, fd: FormData) {
  const u = await requireOps();
  const note = str(fd, "note").slice(0, 2000);
  if (str(fd, "op") === "back") {
    if (!note) return;
    await sendDrawingBack(designId, note, actor(u));
  } else await sendDrawingToCustomer(designId, note, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function saveDesignerAction(fd: FormData) {
  const u = await requireOps();
  const email = str(fd, "email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
  const markup = Number(str(fd, "markupPct"));
  const d = { name: str(fd, "name").slice(0, 120), email: email.slice(0, 200), markupPct: Number.isFinite(markup) && markup >= 0 && markup <= 100 ? markup : 10 };
  await saveDesigner(d);
  await logActivity(actor(u), "settings", "designer", `Set the designer to ${d.name || "(no name)"}${d.email ? ` <${d.email}>` : ""}, markup ${d.markupPct}%`, "/ops/settings");
  revalidatePath("/ops/settings");
}

export async function startDrawingAction(jobId: string, designId: string, fd: FormData) {
  const u = await requireOps();
  await startDrawing(designId, str(fd, "paid") === "yes", actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function drawingPaidAction(jobId: string, designId: string) {
  const u = await requireOps();
  await markDrawingPaid(designId, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function teamDesignMessageAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const text = str(fd, "text").slice(0, 3000);
  if (!text) return;
  await postDesignMessage(jobId, `team:${u}`, text);
  revalidatePath(`/ops/jobs/${jobId}`);
}

/* ---------- PP-QC ---------- */

const num = (fd: FormData, k: string) => Number(str(fd, k).replace(",", "."));
function checkInput(fd: FormData) {
  const v = { label: str(fd, "label").slice(0, 80), how: str(fd, "how").slice(0, 200), nominal: num(fd, "nominal"), tolMinus: Math.abs(num(fd, "tolMinus")), tolPlus: Math.abs(num(fd, "tolPlus")), exact: Math.abs(num(fd, "exact")) };
  if (!v.label) throw new Error("Name the check, e.g. Hole diameter");
  if (![v.nominal, v.tolMinus, v.tolPlus, v.exact].every(Number.isFinite)) throw new Error("Target and tolerances must be numbers");
  return v;
}

export async function qcSetupAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const { ensureQcPlan } = await import("@/lib/qc");
  await ensureQcPlan(jobId, actor(u), str(fd, "unit") === "in" ? "in" : "mm");
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function qcSettingsAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const { setQcSettings } = await import("@/lib/qc");
  await setQcSettings(jobId, { samples: num(fd, "samples"), unit: str(fd, "unit") === "in" ? "in" : "mm" }, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function qcCheckAction(jobId: string, fd: FormData) {
  const u = await requireOps();
  const { addCheck, removeCheck, reviseCheck } = await import("@/lib/qc");
  const op = str(fd, "op");
  if (op === "remove") await removeCheck(jobId, str(fd, "checkId"), actor(u));
  else if (op === "add") await addCheck(jobId, str(fd, "partId"), checkInput(fd), actor(u));
  else await reviseCheck(jobId, str(fd, "checkId"), checkInput(fd), actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}

export async function qcDecideAction(jobId: string, holdId: string, fd: FormData) {
  const u = await requireOps();
  const { decideHold } = await import("@/lib/qc");
  const decision = str(fd, "decision");
  if (!["remake", "rework", "accept", "remeasure"].includes(decision)) throw new Error("Pick a decision");
  await decideHold(jobId, holdId, { decision: decision as "remake", note: str(fd, "note"), customerOk: str(fd, "customerOk") }, actor(u));
  revalidatePath(`/ops/jobs/${jobId}`);
}
