import { requireOps } from "@/lib/auth";
import { findChatRecord, toCsv, torontoTime } from "@/lib/activity";

export const dynamic = "force-dynamic";

/** Every FIND transcript in the current view (customers or team, with search), one row per message. */
export async function GET(request: Request) {
  await requireOps();
  const u = new URL(request.url);
  const who = u.searchParams.get("who") === "team" ? "team" : "customers";
  const { chats } = await findChatRecord({ who, q: (u.searchParams.get("q") ?? "").slice(0, 100), limit: 5000 });
  const rows: (string | number | null)[][] = [["chat", "chat started (Toronto)", "who", "rfq sent", "message time (Toronto)", "speaker", "file", "text"]];
  for (const c of chats) {
    for (const m of c.messages) {
      rows.push([c.id, torontoTime(c.startedAt), who === "team" ? c.userEmail : "website visitor", c.rfqRef, torontoTime(new Date(m.at)),
        m.role === "user" ? (who === "team" ? "team" : "buyer") : "FIND", m.file ?? "", m.text]);
    }
  }
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="find-chats-${who}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
