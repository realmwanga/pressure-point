import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { logActivity } from "@/lib/activity";
import { findProspects, getOutreachSettings, saveOutreachSettings, sendApproved, targetAt } from "@/lib/outreach";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Vercel Cron (vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
 *   ?do=find  early morning: two searches (one shop area, one buyer segment) when fewer than 30 wait for review
 *   ?do=send  weekday morning: send approved emails up to the daily cap
 * Both do nothing unless switched on in CRM → Outreach → Settings.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const what = new URL(req.url).searchParams.get("do");
  const s = await getOutreachSettings();

  if (what === "find") {
    if (!s.autoFind) return NextResponse.json({ skipped: "auto-find is off" });
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.prospects).where(and(eq(t.prospects.status, "review")));
    if (n >= 30) return NextResponse.json({ skipped: `${n} already waiting for review` });
    const targets = [targetAt(s.cursor), targetAt(s.cursor + 1)];
    await saveOutreachSettings({ cursor: s.cursor + 2 });
    const results = await Promise.all(targets.map((x) => findProspects(x, 8, "morning run")));
    const added = results.reduce((a, r) => a + r.added.length, 0);
    await logActivity("system", "outreach", "found", `Morning search found ${added} new businesses to review (${targets.map((x) => `${x.segment}, ${x.area.city}`).join("; ")})`, "/ops/outreach");
    return NextResponse.json({ added, results: results.map((r) => ({ target: r.target, added: r.added.length, rejected: r.rejected.length, error: r.error, cost: r.cost })) });
  }

  if (what === "send") {
    if (!s.autoSend) return NextResponse.json({ skipped: "auto-send is off" });
    const r = await sendApproved();
    const ok = r.sent.filter((x) => x.ok).length;
    if (r.sent.length) await logActivity("system", "outreach", "sent", `Sent ${ok} outreach email${ok === 1 ? "" : "s"}${r.sent.length > ok ? `, ${r.sent.length - ok} failed` : ""}`, "/ops/outreach?tab=sent");
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "use ?do=find or ?do=send" }, { status: 400 });
}
