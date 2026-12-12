import Link from "next/link";
import { Pill, ago } from "@/components/ops/bits";
import { getDb, schema as t } from "@/db";
import { listShops } from "@/lib/jobs";
import { money } from "@/lib/money";

export const metadata = { title: "Shops" };

const TONE = { approved: "ok", applied: "accent", paused: "neutral" } as const;

export default async function Shops() {
  const shops = await listShops();
  const db = await getDb();
  const reqs = await db.select({ shopId: t.shopRequests.shopId, status: t.shopRequests.status, total: t.shopRequests.totalCents }).from(t.shopRequests);
  const stats = (id: string) => {
    const mine = reqs.filter((r) => r.shopId === id);
    const quoted = mine.filter((r) => r.total != null);
    const won = mine.filter((r) => r.status === "awarded");
    return { asked: mine.length, quoted: quoted.length, won: won.length, wonValue: won.reduce((s, r) => s + (r.total ?? 0), 0) };
  };
  const applied = shops.filter((s) => s.status === "applied");

  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <p className="olabel">Supply side</p>
          <h1 className="otitle">Shops</h1>
        </div>
        <Link href="/ops/shops/new" className="obtn obtn--accent">Add a shop</Link>
      </div>
      <p className="osec__lead">
        Only <b>approved</b> shops with laser cutting ticked can be asked to quote. Shops that apply through the website land here as <i>applied</i>. Their job pages never show the customer’s name, company or address.
      </p>
      {applied.length > 0 && (
        <div className="next" style={{ marginBottom: 20 }}>
          <span className="olabel">To review</span>
          <b>{applied.length} shop application{applied.length === 1 ? "" : "s"}</b>
          <span>{applied.map((s) => s.name).join(", ")}</span>
        </div>
      )}
      {shops.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 26 }}>No shops yet.</p>
          <p className="muted">Add the laser shops Jake already works with, or share <Link href="/shops" target="_blank">the shop sign-up page ↗</Link>.</p>
        </div>
      ) : (
        <div className="otable-wrap">
          <table className="otable shoplist">
            <thead>
              <tr><th>Shop</th><th>Status</th><th>City</th><th>Contact</th><th>Laser</th><th className="num">Asked</th><th className="num">Priced</th><th className="num">Won</th><th>Added</th></tr>
            </thead>
            <tbody>
              {shops.map((s) => {
                const st = stats(s.id);
                return (
                  <tr key={s.id}>
                    <td><Link href={`/ops/shops/${s.id}`}>{s.name}</Link>{s.rating && <span className="muted small"> · {s.rating}</span>}</td>
                    <td><Pill tone={TONE[s.status]}>{s.status}</Pill></td>
                    <td>{s.city ?? "—"}</td>
                    <td>{s.contactName}<div className="muted small">{s.email}</div></td>
                    <td className="small">{s.processes.includes("laser-cutting") ? (s.equipment ?? "Yes") : <span className="muted">No</span>}</td>
                    <td className="num">{st.asked}</td>
                    <td className="num">{st.asked ? `${Math.round((st.quoted / st.asked) * 100)}%` : "—"}</td>
                    <td className="num">{st.won}{st.won > 0 && <span className="muted small"> · {money(st.wonValue)}</span>}</td>
                    <td className="muted small">{ago(s.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
