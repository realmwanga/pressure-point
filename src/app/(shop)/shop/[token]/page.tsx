import Link from "next/link";
import { notFound } from "next/navigation";
import { ShopFoot, ShopTop } from "@/components/shop/ShopTop";
import { money } from "@/lib/money";
import { addDays } from "@/lib/pricing";
import { laserSummary, thicknessSummary } from "@/lib/shop-profile";
import { shopHomeByToken } from "@/lib/shops";
import { site } from "@/lib/site";
import { availabilityAction } from "../actions";

export const metadata = { title: "Your shop" };

const day = (iso: string | null) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : null);

export default async function ShopHome({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { token } = await params;
  const { saved } = await searchParams;
  const d = await shopHomeByToken(token);
  if (!d) notFound();
  const { shop, toPrice, priced, making, done } = d;
  const first = shop.contactName.split(" ")[0];
  const approved = shop.status === "approved";

  return (
    <>
      <ShopTop who={shop.name} home={`/shop/${token}`} />
      <main className="sx__main">
        {saved && <p className="sx-note" role="status">Saved. Thanks.</p>}
        <p className="sx-kicker">{shop.name}</p>
        <h1 className="sx-h">{toPrice.length ? `${toPrice.length} job${toPrice.length > 1 ? "s" : ""} to price.` : `Hi ${first}.`}</h1>

        {shop.status === "applied" && (
          <p className="sx-lead">Thanks for signing up. We’ll call you within one working day to switch your shop on. Jobs will show up here.</p>
        )}
        {(shop.status === "paused" || shop.status === "declined") && (
          <p className="sx-lead">Your shop isn’t getting jobs from us right now. Questions? Email <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
        )}

        {approved && (
          <form action={availabilityAction.bind(null, token)} className={`avail${shop.available ? "" : " avail--busy"}`}>
            <div className="avail__state"><span className="avail__dot" />{shop.available ? "Taking jobs" : "Busy, paused"}</div>
            <p>{shop.available ? "We’ll text you when a job fits your laser." : "We won’t send new jobs until you switch back."}</p>
            <input type="hidden" name="available" value={shop.available ? "no" : "yes"} />
            <button className={`bb ${shop.available ? "bb--ghost" : "bb--ok"} bb--sm`}>{shop.available ? "Busy? Pause jobs" : "I’m free, send jobs"}</button>
          </form>
        )}

        {toPrice.length > 0 && (
          <section className="sx-sec">
            <h2>Needs your price</h2>
            {toPrice.map((r) => (
              <Link key={r.token} href={`/s/${r.token}`} className="jobrow jobrow--hot">
                <div><b>{r.ref}</b><span>{r.respondBy ? `Price by ${day(r.respondBy)}` : `Sent ${r.sentAt.toLocaleDateString("en-CA", { month: "short", day: "numeric" })}`}</span></div>
                <i>Price it →</i>
              </Link>
            ))}
          </section>
        )}

        {making.length > 0 && (
          <section className="sx-sec">
            <h2>In your shop</h2>
            {making.map((r) => (
              <Link key={r.token} href={`/s/${r.token}`} className="jobrow">
                <div><b>{r.ref}</b><span>{r.jobStatus === "ready" ? "Ready for pickup" : r.requiredBy ? `Ship by ${day(addDays(r.requiredBy, -2))}` : `${r.leadDays} working days`}</span></div>
                <i>{r.jobStatus === "ordered" ? "Start →" : r.jobStatus === "in_production" ? "Update →" : "Open →"}</i>
              </Link>
            ))}
          </section>
        )}

        {priced.length > 0 && (
          <section className="sx-sec">
            <h2>Priced, waiting on the customer</h2>
            {priced.map((r) => (
              <Link key={r.token} href={`/s/${r.token}`} className="jobrow">
                <div><b>{r.ref}</b><span>{money(r.totalCents ?? 0)} · {r.leadDays} working days</span></div>
                <i>Open</i>
              </Link>
            ))}
          </section>
        )}

        {approved && !toPrice.length && !making.length && !priced.length && (
          <section className="sx-sec"><div className="sx-empty">No jobs right now. We’ll text you when one fits.</div></section>
        )}

        {done.length > 0 && (
          <section className="sx-sec">
            <h2>Done</h2>
            {done.map((r) => (
              <Link key={r.token} href={`/s/${r.token}`} className="jobrow">
                <div><b>{r.ref}</b><span>{money(r.totalCents ?? 0)}</span></div>
                <i>✓</i>
              </Link>
            ))}
          </section>
        )}

        <section className="sx-sec">
          <h2>Your shop</h2>
          <dl className="facts">
            <div><dt>Laser</dt><dd>{laserSummary(shop.laser) ?? "—"}</dd></div>
            <div><dt>Cuts up to</dt><dd>{thicknessSummary(shop.maxThickness) || "—"}</dd></div>
            <div><dt>Texts go to</dt><dd>{shop.phone ?? "—"}</dd></div>
            <div><dt>Paid by</dt><dd>{shop.payoutMethod ?? "Not set yet"}</dd></div>
          </dl>
          <div className="sx-actions"><Link href={`/shop/${token}/edit`} className="bb bb--ghost bb--sm">Change my details</Link></div>
        </section>
        <p className="hint" style={{ marginTop: 24 }}>This page is private to {shop.name}. Bookmark it, and don’t share the link.</p>
      </main>
      <ShopFoot />
    </>
  );
}
