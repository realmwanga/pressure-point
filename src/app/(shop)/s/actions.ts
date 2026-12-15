"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { declineShopRequest, recordShopQuote, shopProgress } from "@/lib/jobs";
import { toCents } from "@/lib/money";
import { officeReport } from "@/lib/qc";

/**
 * Actions for the shop job page. The token in the URL is the only credential,
 * so every action re-reads the request by token and checks its state itself.
 */
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const back = (token: string, e?: string) => redirect(e ? `/s/${token}?e=${encodeURIComponent(e)}` : `/s/${token}`);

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
  if (!["sent", "viewed", "quoted"].includes(x.req.status)) back(token, "This job is closed, so the price can’t be changed.");
  const total = toCents(str(fd, "total", 20).replace(/[$,\s]/g, ""));
  if (!Number.isFinite(total) || total < 100) back(token, "Type your price for the whole job.");
  const lead = Number(str(fd, "lead", 4));
  if (!Number.isInteger(lead) || lead < 1 || lead > 120) back(token, "How many working days do you need?");
  await recordShopQuote(x.req.id, { totalCents: total, leadDays: lead, notes: str(fd, "notes", 1000) }, `shop:${x.shop.name}`);
  back(token);
}

export async function shopDeclineAction(token: string, fd: FormData) {
  const x = await reqFor(token);
  if (!x || !["sent", "viewed", "quoted"].includes(x.req.status)) return;
  await declineShopRequest(x.req.id, str(fd, "reason"), `shop:${x.shop.name}`);
  back(token);
}

export async function shopProgressAction(token: string, fd: FormData) {
  const status = str(fd, "status");
  if (status !== "in_production" && status !== "ready") return;
  try {
    await shopProgress(token, status, str(fd, "note"));
  } catch (e) {
    back(token, (e as Error).message);
  }
  back(token);
}

export async function shopOfficeReportAction(token: string, fd: FormData) {
  try {
    await officeReport(token, str(fd, "problem", 1000));
  } catch (e) {
    back(token, (e as Error).message);
  }
  back(token);
}
