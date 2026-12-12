import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb, schema as t } from "@/db";

export const metadata = { title: "Customer chats" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function FindChatsPage() {
  const db = await getDb();
  const chats = await db.select().from(t.findChats).orderBy(desc(t.findChats.lastAt)).limit(100);
  const week = chats.filter((c) => c.lastAt.getTime() > Date.now() - 7 * 864e5);
  const stat = {
    chats: week.length,
    drawings: week.filter((c) => c.files > 0).length,
    drafts: week.filter((c) => c.draft).length,
    sent: week.filter((c) => c.rfqRef).length,
  };

  return (
    <div className="owrap" style={{ maxWidth: 980 }}>
      <div className="ohead">
        <div>
          <p className="olabel">FIND on pressurepoint.ca · what buyers ask</p>
          <h1 className="otitle">Customer chats</h1>
        </div>
        <Link href="/ops/find" className="obtn">Ask FIND ←</Link>
      </div>

      <div className="fchat-stats">
        <div><b>{stat.chats}</b><span>chats, last 7 days</span></div>
        <div><b>{stat.drawings}</b><span>sent a drawing or photo</span></div>
        <div><b>{stat.drafts}</b><span>got a request filled in</span></div>
        <div><b>{stat.sent}</b><span>sent the RFQ</span></div>
      </div>

      {chats.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 26 }}>No chats yet.</p>
          <p className="muted">When someone uses &ldquo;Ask FIND&rdquo; on the website, the conversation shows up here.</p>
        </div>
      ) : (
        <div className="fchat-list">
          {chats.map((c) => (
            <details key={c.id} className="fchat">
              <summary>
                <span className="fchat__when">{when(c.lastAt)}</span>
                <span className="fchat__first">{c.messages.find((m) => m.role === "user")?.text.slice(0, 110) ?? "—"}</span>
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
                    <span className="olabel">{m.role === "user" ? "Buyer" : "FIND"}{m.file ? ` · sent ${m.file}` : ""}</span>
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
                <p className="muted small">Started on {c.page ?? "the site"} · {when(c.startedAt)}</p>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
