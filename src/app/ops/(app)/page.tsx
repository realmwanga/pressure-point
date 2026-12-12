import Link from "next/link";
import { Due, StatusPill, ago } from "@/components/ops/bits";
import type { JobStatus } from "@/db/schema";
import { listJobs } from "@/lib/jobs";
import { money } from "@/lib/money";
import { PIPELINE } from "@/lib/status";

export const metadata = { title: "Pipeline" };

const COLS: JobStatus[] = ["new", "drawing", "quoting", "quoted", "ordered", "in_production", "ready", "shipped"];

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const all = await listJobs();
  const needle = q.trim().toLowerCase();
  const jobs = needle
    ? all.filter((j) => `${j.ref} ${j.company} ${j.contact}`.toLowerCase().includes(needle))
    : all;

  const by = (s: JobStatus[]) => all.filter((j) => s.includes(j.status));
  const sum = (rows: typeof all, k: "quoteTotal" | "quoteCost") => rows.reduce((t, j) => t + (j[k] ?? 0), 0);
  const since = Date.now() - 30 * 86400000;
  const won = all.filter((j) => ["ordered", "in_production", "ready", "shipped", "delivered"].includes(j.status) && new Date(j.updatedAt).getTime() > since);
  const quotedOut = by(["quoted"]);
  const onOrder = by(["ordered", "in_production", "ready", "shipped"]);
  const wonValue = sum(won, "quoteTotal");
  const wonMargin = wonValue - sum(won, "quoteCost");

  const kpis = [
    { k: "Need a quote", v: String(by(["new", "drawing", "quoting"]).length), s: `${by(["new"]).length} not yet sent to shops · ${by(["drawing"]).length} being drawn` },
    { k: "Quotes out", v: money(sum(quotedOut, "quoteTotal")), s: `${quotedOut.length} waiting on customers` },
    { k: "On order", v: money(sum(onOrder, "quoteTotal")), s: `${onOrder.length} jobs in the shops` },
    { k: "Won · 30 days", v: money(wonValue), s: wonValue ? `${money(wonMargin)} margin · ${((wonMargin / wonValue) * 100).toFixed(0)}%` : "No orders yet" },
  ];
  const closed = jobs.filter((j) => !COLS.includes(j.status)).slice(0, 12);

  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <p className="olabel">Laser cutting</p>
          <h1 className="otitle">Pipeline</h1>
        </div>
        <a className="obtn obtn--ghost" href="/ops/report/pdf">Pipeline report (PDF)</a>
        <form className="osearch" role="search">
          <input name="q" defaultValue={q} placeholder="Search ref, company, contact" className="input" />
        </form>
      </div>

      <div className="kpis">
        {kpis.map((x) => (
          <div className="kpi" key={x.k}>
            <span className="kpi__k">{x.k}</span>
            <span className="kpi__v">{x.v}</span>
            <span className="kpi__s">{x.s}</span>
          </div>
        ))}
      </div>

      {all.length === 0 ? (
        <div className="empty">
          <p className="otitle" style={{ fontSize: 28 }}>No jobs yet.</p>
          <p className="muted">New RFQs from the website land here. <Link href="/rfq" target="_blank">Open the quote form ↗</Link> to try it.</p>
        </div>
      ) : (
        <div className="board">
          {COLS.map((c) => {
            const col = jobs.filter((j) => j.status === c);
            const meta = PIPELINE.find((p) => p.key === c)!;
            return (
              <section className="bcol" key={c} aria-label={meta.label}>
                <header className="bcol__head">
                  <span>{meta.label}</span>
                  <b>{col.length}</b>
                </header>
                <p className="bcol__hint">{meta.hint}</p>
                <div className="bcol__list">
                  {col.map((j) => (
                    <Link key={j.id} href={`/ops/jobs/${j.id}`} className="jcard">
                      <div className="jcard__top">
                        <span className="jcard__ref">{j.ref}</span>
                        <Due iso={j.requiredBy} flexible={j.dateFlexible} />
                      </div>
                      <div className="jcard__co">{j.company}</div>
                      <div className="jcard__meta">
                        <span>{j.parts} part{j.parts === 1 ? "" : "s"} · {j.qty.toLocaleString()} pcs</span>
                        {j.nda && <span className="tag">NDA</span>}
                      </div>
                      <div className="jcard__foot">
                        {c === "quoting" ? (
                          <span>{j.shopQuotes}/{j.shopRequests} shops in</span>
                        ) : j.quoteTotal != null ? (
                          <span>{money(j.quoteTotal)} <i>{money(j.quoteTotal - (j.quoteCost ?? 0))} margin</i></span>
                        ) : (
                          <span>Not quoted</span>
                        )}
                        <span className="jcard__age">{ago(j.updatedAt)}</span>
                      </div>
                    </Link>
                  ))}
                  {col.length === 0 && <div className="bcol__empty">—</div>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {closed.length > 0 && (
        <section className="osec">
          <h2 className="osec__title">Delivered &amp; closed</h2>
          <table className="otable">
            <thead><tr><th>Ref</th><th>Company</th><th>Status</th><th className="num">Value</th><th className="num">Margin</th><th>Updated</th></tr></thead>
            <tbody>
              {closed.map((j) => (
                <tr key={j.id}>
                  <td><Link href={`/ops/jobs/${j.id}`} className="mono">{j.ref}</Link></td>
                  <td>{j.company}</td>
                  <td><StatusPill status={j.status} /></td>
                  <td className="num">{j.quoteTotal != null ? money(j.quoteTotal) : "—"}</td>
                  <td className="num">{j.quoteTotal != null ? money(j.quoteTotal - (j.quoteCost ?? 0)) : "—"}</td>
                  <td className="muted">{ago(j.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
