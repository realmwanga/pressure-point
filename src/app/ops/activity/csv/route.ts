import { requireOps } from "@/lib/auth";
import { activityFeed, FEED_FILTERS, toCsv, torontoTime, type FeedFilter } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requireOps();
  const u = new URL(request.url);
  const f = u.searchParams.get("f") as FeedFilter;
  const filter = FEED_FILTERS.some((x) => x.key === f) ? f : "all";
  const { items } = await activityFeed({ filter, q: (u.searchParams.get("q") ?? "").slice(0, 100), limit: 10000 });
  const rows: (string | null | undefined)[][] = [["time (Toronto)", "area", "who", "job", "what"]];
  for (const i of items) rows.push([torontoTime(i.at), i.area, i.who, i.job, i.what]);
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="activity-${filter}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
