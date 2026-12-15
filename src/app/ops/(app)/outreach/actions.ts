"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { ProspectKind, ProspectStatus } from "@/db/schema";
import { requireOps } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import {
  addProspectByHand, draftFor, getOutreachSettings, isSuppressed, saveOutreachSettings, sendApproved, sendTest, suppress,
} from "@/lib/outreach";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const PATH = "/ops/outreach";

export async function approveAction(fd: FormData) {
  const u = await requireOps();
  const id = str(fd, "id"), subject = str(fd, "subject").slice(0, 200), body = str(fd, "body").replace(/\r\n?/g, "\n").slice(0, 4000);
  if (!subject || !body) return;
  const db = await getDb();
  await db.update(t.prospects).set({ status: "approved", subject, body, reviewedBy: u, reviewedAt: new Date(), sendError: null })
    .where(and(eq(t.prospects.id, id), eq(t.prospects.status, "review")));
  revalidatePath(PATH);
}

export async function approveAllAction() {
  const u = await requireOps();
  const db = await getDb();
  const s = await getOutreachSettings();
  const rows = await db.select().from(t.prospects).where(eq(t.prospects.status, "review"));
  for (const p of rows) {
    const d = draftFor(p, s);
    await db.update(t.prospects).set({ status: "approved", subject: d.subject, body: d.body, reviewedBy: u, reviewedAt: new Date() })
      .where(and(eq(t.prospects.id, p.id), eq(t.prospects.status, "review")));
  }
  await logActivity(`ops:${u}`, "outreach", "approved", `Approved ${rows.length} outreach emails as written`, PATH);
  revalidatePath(PATH);
}

export async function neverAction(fd: FormData) {
  fd.set("never", "1");
  return skipAction(fd);
}

export async function skipAction(fd: FormData) {
  const u = await requireOps();
  const id = str(fd, "id");
  const never = str(fd, "never") === "1";
  const db = await getDb();
  const [p] = await db.update(t.prospects).set({ status: "skipped", reviewedBy: u, reviewedAt: new Date() }).where(eq(t.prospects.id, id)).returning();
  if (p && never) await suppress(p.email, `team: never contact (${u})`, true);
  revalidatePath(PATH);
}

/** Put an approved (not yet sent) email back into review, or bring a skipped one back. */
export async function backToReviewAction(fd: FormData) {
  await requireOps();
  const db = await getDb();
  const id = str(fd, "id");
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.id, id) });
  if (!p || !["approved", "skipped"].includes(p.status)) return;
  await db.update(t.prospects).set({ status: "review" }).where(eq(t.prospects.id, id));
  revalidatePath(PATH);
}

const OUTCOMES: Partial<Record<ProspectStatus, string>> = {
  replied: "replied", not_interested: "not interested", bounced: "bounced", unsubscribed: "asked us to stop",
};

export async function outcomeAction(fd: FormData) {
  const u = await requireOps();
  const id = str(fd, "id");
  const status = str(fd, "status") as ProspectStatus;
  if (!(status in OUTCOMES) && status !== "sent") return;
  const db = await getDb();
  const [p] = await db.update(t.prospects).set({ status, outcomeAt: status === "sent" ? null : new Date() }).where(eq(t.prospects.id, id)).returning();
  if (!p) return;
  if (status === "unsubscribed" || status === "not_interested") await suppress(p.email, `${OUTCOMES[status]} (marked by ${u})`, true);
  if (status === "bounced") await suppress(p.email, "bounced");
  if (status !== "sent") await logActivity(`ops:${u}`, "outreach", status, `${p.company} ${OUTCOMES[status]}`, `${PATH}?tab=sent`);
  revalidatePath(PATH);
}

export type SendState = { msg?: string; ok?: boolean } | null;

export async function sendNowAction(_: SendState, fd: FormData): Promise<SendState> {
  const u = await requireOps();
  const limit = Math.max(1, Math.min(25, Number(str(fd, "limit")) || 5));
  const r = await sendApproved({ limit, budgetMs: 200_000 });
  const ok = r.sent.filter((x) => x.ok);
  const bad = r.sent.filter((x) => !x.ok);
  if (r.sent.length) await logActivity(`ops:${u}`, "outreach", "sent", `Sent ${ok.length} outreach email${ok.length === 1 ? "" : "s"}${bad.length ? `, ${bad.length} failed` : ""}`, `${PATH}?tab=sent`);
  revalidatePath(PATH);
  if (!r.sent.length) return { msg: r.note ?? "Nothing was sent." };
  return {
    ok: !bad.length,
    msg: `Sent ${ok.length}${ok.length ? `: ${ok.map((x) => x.company).join(", ")}` : ""}.${bad.length ? ` Failed ${bad.length}: ${bad[0].error}` : ""}`,
  };
}

export async function testAction(_: SendState, fd: FormData): Promise<SendState> {
  const u = await requireOps();
  const db = await getDb();
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.id, str(fd, "id")) });
  if (!p) return { msg: "Not found." };
  const subject = str(fd, "subject"), body = str(fd, "body");
  try {
    await sendTest(subject && body ? { ...p, subject, body } : p, u);
    return { ok: true, msg: `Test sent to ${u}.` };
  } catch (e) {
    return { msg: e instanceof Error ? e.message : "Test failed." };
  }
}

export async function saveSettingsAction(fd: FormData) {
  const u = await requireOps();
  const before = await getOutreachSettings();
  const next = await saveOutreachSettings({
    senderName: str(fd, "senderName").slice(0, 80) || before.senderName,
    senderTitle: str(fd, "senderTitle").slice(0, 80),
    mailingAddress: str(fd, "mailingAddress").slice(0, 200),
    dailyCap: Number(str(fd, "dailyCap")),
    autoSend: str(fd, "autoSend") === "on",
    shopSubject: str(fd, "shopSubject").slice(0, 200) || before.shopSubject,
    shopBody: str(fd, "shopBody").replace(/\r\n?/g, "\n").slice(0, 4000) || before.shopBody,
    buyerSubject: str(fd, "buyerSubject").slice(0, 200) || before.buyerSubject,
    buyerBody: str(fd, "buyerBody").replace(/\r\n?/g, "\n").slice(0, 4000) || before.buyerBody,
  });
  const changed = (["autoSend", "dailyCap", "mailingAddress", "senderName"] as const).filter((k) => before[k] !== next[k]);
  const tpl = before.shopBody !== next.shopBody || before.buyerBody !== next.buyerBody || before.shopSubject !== next.shopSubject || before.buyerSubject !== next.buyerSubject;
  await logActivity(`ops:${u}`, "settings", "outreach_settings",
    `Outreach settings saved${changed.length ? `: ${changed.map((k) => `${k} ${String(before[k]) || "(empty)"} → ${String(next[k]) || "(empty)"}`).join(", ")}` : ""}${tpl ? " (email wording changed)" : ""}`, `${PATH}?tab=settings`);
  revalidatePath(PATH);
}

/** The team sent an approved email from their own mailbox: record it so nobody sends it twice. */
export async function markSentAction(fd: FormData) {
  const u = await requireOps();
  const db = await getDb();
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.id, str(fd, "id")) });
  if (!p || p.status !== "approved") return;
  if (await isSuppressed(p.email)) {
    await db.update(t.prospects).set({ status: "unsubscribed" }).where(eq(t.prospects.id, p.id));
  } else {
    await db.update(t.prospects).set({ status: "sent", sentAt: new Date(), sentFrom: `by hand (${u})`, sendError: null })
      .where(and(eq(t.prospects.id, p.id), eq(t.prospects.status, "approved")));
    await logActivity(`ops:${u}`, "outreach", "sent", `Emailed ${p.company} (${p.email}) by hand`, `${PATH}?tab=sent`);
  }
  revalidatePath(PATH);
}

export type AddState = { ok?: boolean; msg?: string; n?: number } | null;

export async function addByHandAction(prev: AddState, fd: FormData): Promise<AddState> {
  const u = await requireOps();
  const kind = (str(fd, "kind") === "shop" ? "shop" : "buyer") as ProspectKind;
  const company = str(fd, "company");
  const r = await addProspectByHand({
    kind, company, email: str(fd, "email"), contactName: str(fd, "contactName"), phone: str(fd, "phone"), sourceUrl: str(fd, "sourceUrl"),
  }, u);
  if (!r.ok) return { ok: false, msg: r.error, n: prev?.n ?? 0 };
  await logActivity(`ops:${u}`, "outreach", "added", `Added ${company} to outreach`, PATH);
  revalidatePath(PATH);
  return { ok: true, msg: `Added ${company}. It's in To review below.${r.note ? ` ${r.note}` : ""}`, n: (prev?.n ?? 0) + 1 };
}
