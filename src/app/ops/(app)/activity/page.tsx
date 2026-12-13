import Link from "next/link";
import { requireOps } from "@/lib/auth";
import { activityFeed, FEED_FILTERS, type FeedFilter, type FeedItem } from "@/lib/activity";

export const metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

const TZ = "America/Toronto";
const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ, weekday: "long", month: "long", day: "numeric", year: "numeric" });
const time = (d: Date) => d.toLocaleTimeString("en-CA", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const AREA: Record<FeedItem["area"], [string, string]> = {
  job: ["Job", "pill--t-info"],
  shop: ["Shop", "pill--t-accent"],
  team: ["Team", "pill--t-neutral"],
  settings: ["Settings", "pill--t-warn"],
  find: ["FIND", "pill--t-ok"],
};

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; before?: string }> }) {
  await requireOps();
  const sp = await searchParams;
  const filter = (FEED_FILTERS.some((x) => x.key === sp.f) ? sp.f : "all") as FeedFilter;
  const q = (sp.q ?? "").slice(0, 100);
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? new Date(sp.before) : null;
  const { items, next } = await activityFeed({ filter, q, before });

  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ f: filter === "all" ? undefined : filter, q: q || undefined, ...o })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  const days: { label: string; items: FeedItem[] }[] = [];
  for (const i of items) {
    const label = day(i.at);
    if (days.at(-1)?.label !== label) days.push({ label, items: [] });
    days.at(-1)!.items.push(i);
  }

  return (
    <div className="owrap" style={{ maxWidth: 1080 }}>
      <div className="ohead">
        <div>
          <p className="olabel">Everything that happened, newest first</p>
          <h1 className="otitle">Activity</h1>
        </div>
        <a className="obtn obtn--ghost" href={`/ops/activity/csv${href({})}`}>Download (CSV)</a>
      </div>

      <div className="otabs">
        {FEED_FILTERS.map((x) => (
          <Link key={x.key} href={href({ f: x.key === "all" ? "" : x.key })} aria-current={filter === x.key ? "page" : undefined}>{x.label}</Link>
        ))}
        <form className="osearch" role="search">
          {filter !== "all" && <input type="hidden" name="f" value={filter} />}
          <input name="q" defaultValue={q} placeholder="Search job ref, shop, person, words…" className="input" />
        </form>
      </div>

      {before && <p className="muted small" style={{ margin: "0 0 10px" }}>Showing older activity · <Link href={href({ before: undefined })}>back to newest</Link></p>}

      {items.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 26 }}>{q ? "Nothing matches." : "Nothing yet."}</p>
          <p className="muted">RFQs, prices, quotes, shop sign-ups, sign-ins, setting changes and FIND chats all show up here.</p>
        </div>
      ) : (
        days.map((d) => (
          <section key={d.label} className="alog">
            <h2 className="osec__title">{d.label}</h2>
            <ol className="alog__list">
              {d.items.map((i) => (
                <li key={i.id} className="alog__row">
                  <span className="alog__time">{time(i.at)}</span>
                  <span className={`pill ${AREA[i.area][1]}`}>{AREA[i.area][0]}</span>
                  <span className="alog__what">
                    <b>{i.who}</b>
                    {i.job && <> · <span className="mono">{i.job}</span></>}
                    <span className="alog__text">{i.what}</span>
                  </span>
                  {i.link ? <Link className="olink" href={i.link}>Open →</Link> : <span />}
                </li>
              ))}
            </ol>
          </section>
        ))
      )}

      {next && (
        <div className="opager">
          <span />
          <Link className="obtn obtn--ghost" href={href({ before: next.toISOString() })}>Older →</Link>
        </div>
      )}
    </div>
  );
}
