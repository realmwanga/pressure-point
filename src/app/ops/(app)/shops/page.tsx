import Link from "next/link";
import { site } from "@/lib/site";
import { Pill, ago } from "@/components/ops/bits";
import { getDb, schema as t } from "@/db";
import { listShops } from "@/lib/jobs";
import { money } from "@/lib/money";
import { laserSummary, thicknessSummary } from "@/lib/shop-profile";
import { approveShopAction, shopStatusAction } from "../../actions";

export const metadata = { title: "Shops" };

const TONE = { approved: "ok", applied: "accent", paused: "neutral", declined: "err" } as const;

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
  const rest = shops.filter((s) => s.status !== "applied");
  const live = shops.filter((s) => s.status === "approved");

  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <p className="olabel">Supply side · {live.length} approved · {live.filter((s) => s.available).length} taking jobs</p>
          <h1 className="otitle">Shops</h1>
        </div>
        <div className="btn-row">
          <a href={`${site.url}/partners`} target="_blank" className="obtn obtn--ghost">Shop page ↗</a>
          <Link href="/ops/shops/new" className="obtn obtn--accent">Add a shop by hand</Link>
        </div>
      </div>

      {applied.length > 0 && (
        <section className="osec">
          <h2 className="osec__title">To approve · {applied.length} <span className="muted">· call them first, then approve</span></h2>
          <div className="review">
            {applied.map((s) => (
              <div className="review__card" key={s.id}>
                <div className="review__head">
                  <div><Link href={`/ops/shops/${s.id}`} className="review__name">{s.name}</Link><span className="muted"> · {s.city ?? "—"}</span></div>
                  <span className="muted small">signed up {ago(s.createdAt)}</span>
                </div>
                <dl className="kv kv--2">
                  <div><dt>Contact</dt><dd>{s.contactName} · {s.phone ? <a href={`tel:${s.phone}`}>{s.phone}</a> : "no phone"}</dd></div>
                  <div><dt>Laser</dt><dd>{laserSummary(s.laser) ?? s.equipment ?? "—"}</dd></div>
                  <div><dt>Cuts up to</dt><dd>{thicknessSummary(s.maxThickness) || "—"}</dd></div>
                  <div><dt>Room</dt><dd>{[s.hours, s.turnaround].filter(Boolean).join(" · ") || "—"}</dd></div>
                </dl>
                <div className="review__actions">
                  <form action={approveShopAction.bind(null, s.id)}><button className="obtn obtn--accent">Approve</button></form>
                  <form action={shopStatusAction.bind(null, s.id)}><input type="hidden" name="status" value="declined" /><button className="obtn obtn--ghost">Not a fit</button></form>
                  <Link href={`/ops/shops/${s.id}`} className="obtn obtn--ghost">Details</Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {shops.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 26 }}>No shops yet.</p>
          <p className="muted">Text the shops Jake knows this link: <b className="mono">pressurepoint.ca/partners</b>. They sign up in 3 minutes from their phone.</p>
        </div>
      ) : rest.length > 0 && (
        <div className="otable-wrap">
          <table className="otable shoplist">
            <thead>
              <tr><th>Shop</th><th>Status</th><th>City</th><th>Laser</th><th>Cuts up to</th><th className="num">Asked</th><th className="num">Priced</th><th className="num">Won</th></tr>
            </thead>
            <tbody>
              {rest.map((s) => {
                const st = stats(s.id);
                return (
                  <tr key={s.id}>
                    <td><Link href={`/ops/shops/${s.id}`}>{s.name}</Link><div className="muted small">{s.contactName}{s.phone ? ` · ${s.phone}` : ""}</div></td>
                    <td><Pill tone={TONE[s.status]}>{s.status}</Pill>{s.status === "approved" && !s.available && <> <Pill tone="warn">busy</Pill></>}</td>
                    <td>{s.city ?? "—"}</td>
                    <td className="small">{laserSummary(s.laser) ?? s.equipment ?? "—"}</td>
                    <td className="small">{thicknessSummary(s.maxThickness) || "—"}</td>
                    <td className="num">{st.asked}</td>
                    <td className="num">{st.asked ? `${Math.round((st.quoted / st.asked) * 100)}%` : "—"}</td>
                    <td className="num">{st.won}{st.won > 0 && <span className="muted small"> · {money(st.wonValue)}</span>}</td>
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
