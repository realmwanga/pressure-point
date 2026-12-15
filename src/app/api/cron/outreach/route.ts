import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { getOutreachSettings, sendApproved } from "@/lib/outreach";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Vercel Cron (vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>".
 *   ?do=send  weekday morning: send approved emails up to the daily cap
 * Does nothing unless switched on in CRM → Outreach → Settings.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  const what = new URL(req.url).searchParams.get("do");
  const s = await getOutreachSettings();

  if (what === "send") {
    if (!s.autoSend) return NextResponse.json({ skipped: "auto-send is off" });
    const r = await sendApproved();
    const ok = r.sent.filter((x) => x.ok).length;
    if (r.sent.length) await logActivity("system", "outreach", "sent", `Sent ${ok} outreach email${ok === 1 ? "" : "s"}${r.sent.length > ok ? `, ${r.sent.length - ok} failed` : ""}`, "/ops/outreach?tab=sent");
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "use ?do=send" }, { status: 400 });
}
