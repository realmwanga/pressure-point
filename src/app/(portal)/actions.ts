"use server";
import { redirect } from "next/navigation";
import { getDb, schema as t } from "@/db";
import { eq } from "drizzle-orm";
import { acceptQuote, declineQuote, declineShopRequest, recordShopQuote, shopProgress } from "@/lib/jobs";
import { toCents } from "@/lib/money";

/**
 * Actions for the no-login pages. The token in the URL is the only credential,
 * so every action re-reads the record by token and checks its state itself.
 */
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const back = (path: string, e?: string) => redirect(e ? `${path}?e=${encodeURIComponent(e)}` : path);

/* ---------- customer quote ---------- */

export async function acceptQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const name = str(fd, "name", 120);
  const po = str(fd, "po", 60);
  if (!name) back(`/q/${token}`, "Please type your name to accept.");
  if (fd.get("agree") !== "on") back(`/q/${token}`, "Please tick the box to confirm the files and terms.");
  try {
    await acceptQuote(token, { name, po });
  } catch (e) {
    back(`/q/${token}`, (e as Error).message);
  }
  back(`/q/${token}`);
}

export async function declineQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  await declineQuote(token, str(fd, "reason"));
  back(`/q/${token}`);
}

/* ---------- shop job page ---------- */

async function reqFor(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.token, token) });
  if (!req) return null;
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) });
  return { req, shop: shop! };
}

export async function shopQuoteAction(token: string, fd: FormData) {
  const x = await reqFor(token);
  if (!x) return;
  if (!["sent", "viewed", "quoted"].includes(x.req.status)) back(`/s/${token}`, "This request is closed, so the price can't be changed.");
  const db = await getDb();
  const parts = await db.query.parts.findMany({ where: eq(t.parts.jobId, x.req.jobId) });
  const lines = parts.map((p) => ({ partId: p.id, unitCents: toCents(str(fd, `unit_${p.id}`, 20)) }));
  if (lines.some((l) => !Number.isFinite(l.unitCents) || l.unitCents <= 0)) back(`/s/${token}`, "Please enter a unit price for every part.");
  const lead = Number(str(fd, "lead", 4));
  if (!Number.isInteger(lead) || lead < 1 || lead > 120) back(`/s/${token}`, "Please enter a lead time in working days.");
  const extra = toCents(str(fd, "extra", 20) || "0");
  await recordShopQuote(x.req.id, { lines, extraCents: Number.isFinite(extra) && extra > 0 ? extra : 0, leadDays: lead, notes: str(fd, "notes", 1000) }, `shop:${x.shop.name}`);
  back(`/s/${token}`);
}

export async function shopDeclineAction(token: string, fd: FormData) {
  const x = await reqFor(token);
  if (!x || !["sent", "viewed"].includes(x.req.status)) return;
  await declineShopRequest(x.req.id, str(fd, "reason"), `shop:${x.shop.name}`);
  back(`/s/${token}`);
}

export async function shopProgressAction(token: string, fd: FormData) {
  const status = str(fd, "status");
  if (status !== "in_production" && status !== "ready") return;
  try {
    await shopProgress(token, status, str(fd, "note"));
  } catch (e) {
    back(`/s/${token}`, (e as Error).message);
  }
  back(`/s/${token}`);
}
