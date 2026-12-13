import Link from "next/link";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { displayName, requireOps } from "@/lib/auth";
import { findChatRecord } from "@/lib/activity";

export const metadata = { title: "FIND chats" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const PER_PAGE = 50;

export default async function FindChatsPage({ searchParams }: { searchParams: Promise<{ who?: string; q?: string; page?: string; open?: string }> }) {
  await requireOps();
  const sp = await searchParams;
  const who = sp.who === "team" ? "team" : "customers";
  const q = (sp.q ?? "").slice(0, 100);
  const page = Math.max(1, Number(sp.page) || 1);
  const { chats, more, total } = await findChatRecord({ who, q, offset: (page - 1) * PER_PAGE, limit: PER_PAGE });

  const db = await getDb();
  const week = await db.select({ files: t.findChats.files, draft: t.findChats.draft, rfqRef: t.findChats.rfqRef }).from(t.findChats)
    .where(and(eq(t.findChats.kind, "public"), gt(t.findChats.lastAt, new Date(Date.now() - 7 * 864e5))));
  const stat = {
    chats: week.length,
    drawings: week.filter((c) => c.files > 0).length,
    drafts: week.filter((c) => c.draft).length,
    sent: week.filter((c) => c.rfqRef).length,
  };
  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ who, q: q || undefined, ...o })) if (v !== undefined && v !== "") p.set(k, String(v));
    return `?${p}`;
  };

  return (
    <div className="owrap" style={{ maxWidth: 980 }}>
      <div className="ohead">
        <div>
          <p className="olabel">Every conversation with FIND, kept in full</p>
          <h1 className="otitle">FIND chats</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a className="obtn obtn--ghost" href={`/ops/find/chats/csv${qs({})}`}>Download (CSV)</a>
          <Link href="/ops/find" className="obtn">Ask FIND ←</Link>
        </div>
      </div>

      <div className="otabs">
        <Link href={`?who=customers${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={who === "customers" ? "page" : undefined}>Customers on the website</Link>
        <Link href={`?who=team${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={who === "team" ? "page" : undefined}>Team in the CRM</Link>
        <form className="osearch" role="search">
          <input type="hidden" name="who" value={who} />
          <input name="q" defaultValue={q} placeholder="Search what was said, RFQ ref…" className="input" />
        </form>
      </div>

      {who === "customers" && !q && page === 1 && (
        <div className="fchat-stats">
          <div><b>{stat.chats}</b><span>chats, last 7 days</span></div>
          <div><b>{stat.drawings}</b><span>sent a drawing or photo</span></div>
          <div><b>{stat.drafts}</b><span>got a request filled in</span></div>
          <div><b>{stat.sent}</b><span>sent the RFQ</span></div>
        </div>
      )}

      <p className="muted small" style={{ margin: "0 0 10px" }}>
        {total} chat{total === 1 ? "" : "s"}{q ? ` matching “${q}”` : ""}{total > PER_PAGE ? ` · page ${page}` : ""}
      </p>

      {chats.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 26 }}>{q ? "Nothing matches." : "No chats yet."}</p>
          <p className="muted">{who === "team" ? "When someone on the team asks FIND in the CRM, the conversation is kept here." : "When someone uses “Ask FIND” on the website, the conversation shows up here."}</p>
        </div>
      ) : (
        <div className="fchat-list">
          {chats.map((c) => (
            <details key={c.id} id={`c-${c.id}`} className="fchat" open={sp.open === c.id}>
              <summary>
                <span className="fchat__when">{when(c.lastAt)}</span>
                <span className="fchat__first">
                  {who === "team" && <b>{displayName(c.userEmail ?? "team")}: </b>}
                  {c.messages.find((m) => m.role === "user")?.text.slice(0, 110) ?? "—"}
                </span>
                <span className="fchat__tags">
                  {c.files > 0 && <span className="pill pill--t-info">{c.files} file{c.files > 1 ? "s" : ""}</span>}
                  {c.draft && !c.rfqRef && <span className="pill pill--t-warn">filled in, not sent</span>}
                  {c.rfqRef && <span className="pill pill--t-ok">{c.rfqRef}</span>}
                  <span className="muted small">{c.turns} msg</span>
                </span>
              </summary>
              <div className="fchat__body">
                {c.messages.map((m, i) => (
                  <div key={i} className={`fchat__m fchat__m--${m.role}`}>
                    <span className="olabel">
                      {m.role === "user" ? (who === "team" ? displayName(c.userEmail ?? "team") : "Buyer") : "FIND"}
                      {m.file ? ` · sent ${m.file}` : ""} · {when(new Date(m.at))}
                    </span>
                    <p>{m.text}</p>
                  </div>
                ))}
                {c.draft && (
                  <div className="fchat__draft">
                    <span className="olabel">Request FIND filled in</span>
                    <ul>{c.draft.parts.map((p, i) => <li key={i}>{p.quantity} × {p.name} · {p.material} · {p.thickness}</li>)}</ul>
                    {(c.draft.name || c.draft.company || c.draft.email) && <p className="small">{[c.draft.name, c.draft.company, c.draft.email, c.draft.phone].filter(Boolean).join(" · ")}</p>}
                    {c.draft.notes && <p className="small muted">{c.draft.notes}</p>}
                  </div>
                )}
                <p className="muted small">Started {who === "team" ? "in the CRM" : `on ${c.page ?? "the site"}`} · {when(c.startedAt)}</p>
              </div>
            </details>
          ))}
        </div>
      )}

      {(page > 1 || more) && (
        <div className="opager">
          {page > 1 ? <Link className="obtn obtn--ghost" href={qs({ page: page - 1 })}>← Newer</Link> : <span />}
          {more && <Link className="obtn obtn--ghost" href={qs({ page: page + 1 })}>Older →</Link>}
        </div>
      )}
    </div>
  );
}
