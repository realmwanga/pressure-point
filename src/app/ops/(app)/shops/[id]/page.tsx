import Link from "next/link";
import { notFound } from "next/navigation";
import { Pill, ago } from "@/components/ops/bits";
import { capabilities } from "@/lib/capabilities";
import { fileLinks, getShop } from "@/lib/jobs";
import { money } from "@/lib/money";
import { baseUrl } from "@/lib/jobs";
import { MATERIAL_ROWS, laserSummary, smsHref } from "@/lib/shop-profile";
import { ensureShopToken, welcomeText } from "@/lib/shops";
import { CopyButton } from "@/components/ops/CopyButton";
import { approveShopAction, deleteShopAction, saveShopAction, shopStatusAction } from "../../../actions";
import { ConfirmDelete } from "@/components/ops/ConfirmDelete";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "new") return { title: "Add shop" };
  const s = await getShop(id);
  return { title: s?.shop.name ?? "Shop" };
}

const REQ_TONE = { sent: "neutral", viewed: "info", quoted: "accent", declined: "err", awarded: "ok", not_awarded: "neutral", withdrawn: "neutral" } as const;

export default async function ShopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ approved?: string; err?: string }> }) {
  const { id } = await params;
  const { approved: justApproved, err } = await searchParams;
  const isNew = id === "new";
  const data = isNew ? null : await getShop(id);
  if (!isNew && !data) notFound();
  const s = data?.shop;
  const links = data ? await fileLinks(data.files) : [];
  const procs = s?.processes ?? ["laser-cutting"];
  const origin = await baseUrl();
  const homeUrl = s ? `${origin}/shop/${await ensureShopToken(s)}` : "";
  const welcome = s ? welcomeText(s, homeUrl) : "";

  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <Link href="/ops/shops" className="olink">← Shops</Link>
          <h1 className="otitle">{s?.name ?? "Add a shop"}</h1>
          {s && <div className="jhead__meta"><Pill tone={s.status === "approved" ? "ok" : s.status === "applied" ? "accent" : s.status === "declined" ? "err" : "neutral"}>{s.status}</Pill>{s.status === "approved" && !s.available && <Pill tone="warn">busy, paused by shop</Pill>}<span className="muted">Signed up {ago(s.createdAt)}{s.agreedAt && " · agreed to the partner deal"}</span></div>}
        </div>
        {s && (
          <div className="btn-row">
            <a className="obtn obtn--ghost" href={homeUrl} target="_blank">Shop’s page ↗</a>
            {s.status !== "approved" && <form action={approveShopAction.bind(null, s.id)}><button className="obtn obtn--accent">Approve</button></form>}
            {s.status === "approved" && <form action={shopStatusAction.bind(null, s.id)}><input type="hidden" name="status" value="paused" /><button className="obtn obtn--ghost">Pause</button></form>}
            {s.status === "applied" && <form action={shopStatusAction.bind(null, s.id)}><input type="hidden" name="status" value="declined" /><button className="obtn obtn--ghost">Not a fit</button></form>}
            {data!.history.length === 0 && <form action={deleteShopAction.bind(null, s.id)}><ConfirmDelete label="Delete shop" cls="obtn obtn--ghost" /></form>}
          </div>
        )}
      </div>
      {err && <div className="banner banner--warn"><span>{err}</span></div>}

      {s && s.status === "approved" && (
        <div className="welcome">
          <b>{justApproved ? `${s.name} is approved. We emailed them their shop page.` : "Approved."}</b>
          <span className="muted">Send the welcome text from your phone so they have the link and your number:</span>
          {s.phone && <a className="obtn obtn--accent obtn--xs" href={smsHref(s.phone, welcome)}>Text welcome</a>}
          <CopyButton text={welcome} label="Copy welcome text" />
        </div>
      )}

      {s && (
        <section className="osec">
          <h2 className="osec__title">Laser profile</h2>
          <div className="tgrid">
            {MATERIAL_ROWS.map((r) => {
              const v = s.maxThickness[r.key];
              return <div key={r.key}><span className="olabel">{r.label}</span><b className={!v || v === "No" ? "no" : ""}>{v && v !== "No" ? `up to ${v}` : "No"}</b></div>;
            })}
          </div>
          <dl className="kv kv--2" style={{ marginTop: 14 }}>
            <div><dt>Laser</dt><dd>{laserSummary(s.laser) ?? s.equipment ?? "—"}</dd></div>
            <div><dt>Other machines</dt><dd>{s.laser?.more ?? "—"}</dd></div>
            <div><dt>Also does</dt><dd>{s.extras.join(", ") || "Laser only"}</dd></div>
            <div><dt>Material on hand</dt><dd>{s.stock ?? "—"}</dd></div>
            <div><dt>Open laser time</dt><dd>{s.hours ?? s.capacity ?? "—"}</dd></div>
            <div><dt>Turnaround</dt><dd>{s.turnaround ?? s.leadTime ?? "—"}</dd></div>
            <div><dt>Delivery</dt><dd>{s.delivers ?? "—"}</dd></div>
            <div><dt>Contact</dt><dd>{s.contactName} · {s.phone ? <a href={`tel:${s.phone}`}>{s.phone}</a> : "—"} · <a href={`mailto:${s.email}`}>{s.email}</a></dd></div>
            <div><dt>Paid by</dt><dd>{s.payoutMethod ?? "Not set"}{s.payoutTo ? ` · ${s.payoutTo}` : ""}</dd></div>
            <div><dt>Invoice as</dt><dd>{s.legalName ?? s.name}{s.hstNumber ? ` · HST ${s.hstNumber}` : " · no HST number yet"}</dd></div>
          </dl>
          <p className="muted small" style={{ marginTop: 10 }}>To change the laser profile, open the shop’s page and tap “Change my details”, or ask the shop to.</p>
        </section>
      )}

      <div className="split2">
        <details open={isNew} className="osec" style={{ marginTop: isNew ? 0 : 28 }}>
        <summary className="osec__title" style={{ cursor: "pointer" }}>{isNew ? "Add a shop by hand" : "Edit contact, status and notes"}</summary>
        <form action={saveShopAction.bind(null, s?.id ?? null)} className="shopform">
          <fieldset>
            <legend>Status</legend>
            <div className="chips">
              {(["applied", "approved", "paused", "declined"] as const).map((v) => (
                <label key={v} className="chip"><input type="radio" name="status" value={v} defaultChecked={(s?.status ?? "approved") === v} /><span>{v === "approved" ? "Approved: can be asked to quote" : v === "applied" ? "Applied: not vetted yet" : v === "declined" ? "Not a fit" : "Paused"}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="grid g-2">
            <label className="field"><span>Shop name</span><input name="name" className="input" required defaultValue={s?.name} /></label>
            <label className="field"><span>City</span><input name="city" className="input" defaultValue={s?.city ?? ""} /></label>
            <label className="field"><span>Contact name</span><input name="contactName" className="input" required defaultValue={s?.contactName} /></label>
            <label className="field"><span>Email (quote requests go here)</span><input name="email" type="email" className="input" required defaultValue={s?.email} /></label>
            <label className="field"><span>Phone</span><input name="phone" className="input" defaultValue={s?.phone ?? ""} /></label>
            <label className="field"><span>Website</span><input name="website" className="input" defaultValue={s?.website ?? ""} /></label>
          </div>
          <fieldset>
            <legend>Processes</legend>
            <div className="chips">
              {capabilities.map((c) => (
                <label key={c.slug} className="chip"><input type="checkbox" name="processes" value={c.slug} defaultChecked={procs.includes(c.slug)} /><span>{c.title}{!c.active && " (later)"}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="grid g-2">
            <label className="field"><span>Laser equipment</span><input name="equipment" className="input" defaultValue={s?.equipment ?? ""} placeholder="e.g. Trumpf 3030 fiber 6 kW" /></label>
            <label className="field"><span>Max sheet / bed</span><input name="envelope" className="input" defaultValue={s?.envelope ?? ""} placeholder="e.g. 5' × 10', 1&quot; mild steel" /></label>
            <label className="field"><span>Materials (comma separated)</span><input name="materials" className="input" defaultValue={s?.materials.join(", ") ?? ""} /></label>
            <label className="field"><span>Certifications (comma separated)</span><input name="certifications" className="input" defaultValue={s?.certifications.join(", ") ?? ""} /></label>
            <label className="field"><span>Capacity</span><input name="capacity" className="input" defaultValue={s?.capacity ?? ""} /></label>
            <label className="field"><span>Typical lead time</span><input name="leadTime" className="input" defaultValue={s?.leadTime ?? ""} /></label>
            <label className="field"><span>Our rating</span><input name="rating" className="input" defaultValue={s?.rating ?? ""} placeholder="e.g. A: fast, clean edges" /></label>
          </div>
          <label className="field"><span>Internal notes (never shown to the shop)</span><textarea name="internalNotes" className="textarea" defaultValue={s?.internalNotes ?? ""} placeholder="Payment terms, who to call, what they're good and bad at…" /></label>
          <div className="shopform__actions">
            <button className="obtn obtn--accent">{isNew ? "Add shop" : "Save changes"}</button>
            <Link href="/ops/shops" className="obtn obtn--ghost">Cancel</Link>
          </div>
        </form>
        </details>

        {s && (
          <aside className="jside" style={{ marginTop: 0 }}>
            {(s.notes || s.volumes.length > 0 || s.employees || s.certNotes) && (
              <div className="card">
                <span className="olabel">From their application</span>
                <dl className="kv">
                  {s.employees && <div><dt>People</dt><dd>{s.employees}</dd></div>}
                  {s.volumes.length > 0 && <div><dt>Volumes</dt><dd>{s.volumes.join(", ")}</dd></div>}
                  {s.certNotes && <div><dt>Cert notes</dt><dd>{s.certNotes}</dd></div>}
                </dl>
                {s.notes && <p className="card__notes">“{s.notes}”</p>}
              </div>
            )}
            {links.length > 0 && (
              <div className="card">
                <span className="olabel">Files they sent</span>
                <ul className="flist" style={{ marginTop: 0 }}>{links.map((l) => <li key={l.url}><a href={l.url}>{l.name}</a><span className="muted">{l.size}</span></li>)}</ul>
              </div>
            )}
            <div className="card">
              <span className="olabel">Quote history</span>
              {data!.history.length === 0 ? <span className="muted">Not asked to quote yet.</span> : (
                <ol className="tl" style={{ marginTop: 0 }}>
                  {data!.history.map(({ r, ref, jobId }) => (
                    <li key={r.id}>
                      <span className="tl__when">{ago(r.sentAt)}</span>
                      <span><Link href={`/ops/jobs/${jobId}`} className="mono">{ref}</Link> <Pill tone={REQ_TONE[r.status]}>{r.status.replace("_", " ")}</Pill>{r.totalCents != null && ` ${money(r.totalCents)}`}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
