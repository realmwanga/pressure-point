"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { ProspectKind, ProspectStatus } from "@/db/schema";
import { requireOps } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import {
  addProspectByHand, draftFor, getOutreachSettings, isSuppressed, renderEmail, saveOutreachSettings, suppress,
} from "@/lib/outreach";
import { mailboxAddress, mailboxReady, sendFromMailbox } from "@/lib/outreach-mail";
import { site } from "@/lib/site";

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

export async function saveSettingsAction(fd: FormData) {
  const u = await requireOps();
  const before = await getOutreachSettings();
  const next = await saveOutreachSettings({
    senderName: str(fd, "senderName").slice(0, 80) || before.senderName,
    senderTitle: str(fd, "senderTitle").slice(0, 80),
    mailingAddress: str(fd, "mailingAddress").slice(0, 200),
    shopSubject: str(fd, "shopSubject").slice(0, 200) || before.shopSubject,
    shopBody: str(fd, "shopBody").replace(/\r\n?/g, "\n").slice(0, 4000) || before.shopBody,
    buyerSubject: str(fd, "buyerSubject").slice(0, 200) || before.buyerSubject,
    buyerBody: str(fd, "buyerBody").replace(/\r\n?/g, "\n").slice(0, 4000) || before.buyerBody,
  });
  const changed = (["mailingAddress", "senderName"] as const).filter((k) => before[k] !== next[k]);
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

/** Remove a contact from the list. Anyone who asked to stop stays blocked, so they can never be added again. */
export async function deleteProspectAction(fd: FormData) {
  const u = await requireOps();
  const db = await getDb();
  const [p] = await db.delete(t.prospects).where(eq(t.prospects.id, str(fd, "id"))).returning();
  if (p) await logActivity(`ops:${u}`, "outreach", "deleted", `Deleted ${p.company} (${p.email}) from the contacts`, `${PATH}?tab=contacts`);
  revalidatePath(PATH);
}

export type SendState = { ok?: boolean; msg?: string } | null;

const unsubHeaders = (token: string, from: string) => ({
  "List-Unsubscribe": `<${site.url}/api/u/${token}>, <mailto:${from}?subject=unsubscribe>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

/** Send one approved email from the outreach mailbox (jake@), with a copy filed in its Sent folder. */
export async function sendOneAction(_: SendState, fd: FormData): Promise<SendState> {
  const u = await requireOps();
  if (process.env.VERCEL_ENV === "preview") return { msg: "Emails to businesses only go out from the live CRM." };
  if (!mailboxReady()) return { msg: "No mailbox connected yet. Use Open in mail app, or add the mailbox settings in Vercel." };
  const s = await getOutreachSettings();
  if (!s.mailingAddress.trim()) return { msg: "Add the mailing address under Wording & settings first. The law requires it." };
  const db = await getDb();
  const id = str(fd, "id");
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.id, id) });
  if (!p || p.status !== "approved") return { msg: "Already sent or moved." };
  if (await isSuppressed(p.email)) {
    await db.update(t.prospects).set({ status: "unsubscribed" }).where(eq(t.prospects.id, p.id));
    revalidatePath(PATH);
    return { msg: `${p.company} asked not to be contacted. Not sent.` };
  }
  // Claim it first, so a double tap or a second person can never send it twice.
  const claimed = await db.update(t.prospects).set({ status: "sent", sentAt: new Date(), sendError: null })
    .where(and(eq(t.prospects.id, p.id), eq(t.prospects.status, "approved"))).returning({ id: t.prospects.id });
  if (!claimed.length) return { msg: "Already sent." };
  const m = renderEmail(p, s);
  try {
    const r = await sendFromMailbox({ fromName: s.senderName, to: p.email, subject: m.subject, text: m.text, html: m.html, headers: unsubHeaders(p.token, mailboxAddress()) });
    await db.update(t.prospects).set({ sentFrom: mailboxAddress(), messageId: r.messageId || null }).where(eq(t.prospects.id, p.id));
    await logActivity(`ops:${u}`, "outreach", "sent", `Emailed ${p.company} (${p.email}) from ${mailboxAddress()}`, `${PATH}?tab=sent`);
    // No revalidate here: the row stays put showing "Sent" so the result is visible; it moves to Sent on the next load.
    return { ok: true, msg: `Sent to ${p.email}.${r.savedTo ? "" : ` It went out, but no copy was saved to Sent (${r.saveError}). Don't send it again.`}` };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Send failed.";
    await db.update(t.prospects).set({ status: "approved", sentAt: null, sendError: error }).where(eq(t.prospects.id, p.id));
    revalidatePath(PATH);
    return { msg: `Not sent: ${error}` };
  }
}

/** Send a sample to the signed-in person, to check the mailbox works and see what businesses get. */
export async function sendTestAction(_: SendState): Promise<SendState> {
  const u = await requireOps();
  if (!mailboxReady()) return { msg: "No mailbox connected yet." };
  const s = await getOutreachSettings();
  const sample = {
    id: "test", kind: "buyer", company: "Sample Company", email: u, contactName: "Sam", city: "Winnipeg", province: "MB",
    hook: "(Your line about the business goes here.)", token: "test", sourceUrl: "https://example.com/contact", domain: "example.com",
    subject: null, body: null,
  } as unknown as Parameters<typeof renderEmail>[0];
  const m = renderEmail(sample, s);
  try {
    const r = await sendFromMailbox({ fromName: s.senderName, to: u, subject: `[TEST] ${m.subject}`, text: m.text, html: m.html });
    return { ok: true, msg: `Test sent to ${u} from ${mailboxAddress()}.${r.savedTo ? ` Copy saved in "${r.savedTo}".` : ` Copy not saved to Sent: ${r.saveError}`}` };
  } catch (e) {
    return { msg: e instanceof Error ? e.message : "Test failed." };
  }
}
