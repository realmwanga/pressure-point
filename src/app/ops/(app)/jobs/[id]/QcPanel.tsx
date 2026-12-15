import { CopyButton } from "@/components/ops/CopyButton";
import { Pill, ago, fmtDateTime } from "@/components/ops/bits";
import type { Part } from "@/db/schema";
import { photoLinks, whoQc, type QcFull } from "@/lib/qc";
import { DECISIONS, STAGES, fmtTol, fmtVal, letter, sampleLabels } from "@/lib/qc-shared";
import { qcCheckAction, qcDecideAction, qcSettingsAction, qcSetupAction } from "../../../actions";

const MARK = { exact: "✓✓", ok: "✓", out: "✗", void: "" } as const;

/** Point 2: Pressure Point's view of PP-QC on a job. Sets the checks, sees every floor entry, decides every hold. */
export async function QcPanel({ jobId, q, parts, origin, canSetUp }: { jobId: string; q: QcFull | null; parts: Part[]; origin: string; canSetUp: boolean }) {
  if (!q) {
    return (
      <section className="osec" id="qc">
        <h2 className="osec__title">Quality check <span className="muted">· PP-QC</span></h2>
        {canSetUp ? (
          <form action={qcSetupAction.bind(null, jobId)} className="inline-form">
            <span className="muted small">No QC plan yet. It fills in overall length, width and thickness from the files; you edit from there.</span>
            <select name="unit" className="select" defaultValue="mm" style={{ width: "auto" }}><option value="mm">mm</option><option value="in">inches</option></select>
            <button className="obtn obtn--accent obtn--xs">Set up QC</button>
          </form>
        ) : (
          <p className="muted small">QC starts when a shop is awarded the job. The plan fills itself in from the files then.</p>
        )}
      </section>
    );
  }
  const { qc, stats, openHolds } = q;
  const u = qc.unit;
  const labels = sampleLabels(qc.samples);
  const floorUrl = `${origin}/f/${qc.token}`;
  const photos = await photoLinks(q.photos);
  const closed = q.holds.filter((h) => h.decision);
  const readingsByCheck = (checkId: string) => q.readings.some((r) => r.checkId === checkId);

  return (
    <section className="osec" id="qc">
      <h2 className="osec__title">Quality check <span className="muted">· PP-QC · the customer sees none of this until you send the report</span></h2>

      <div className={`qcp__head${openHolds.length ? " qcp__head--hold" : ""}`}>
        <div className="qcp__stats">
          {openHolds.length > 0 ? <Pill tone="err">On hold</Pill> : stats.complete ? <Pill tone="ok">All readings in</Pill> : <Pill tone="info">Measuring</Pill>}
          <span><b>{stats.done}</b>/{stats.total} readings</span>
          <span className="qc-exact">✓✓ {stats.exact} exact</span>
          <span className="qc-ok">✓ {stats.ok} in tol.</span>
          <span className="qc-out">✗ {stats.out} out</span>
          {stats.corrections > 0 && <span>{stats.corrections} corrected</span>}
          {qc.round > 1 && <span>Round {qc.round}</span>}
        </div>
        <div className="req__actions" style={{ marginTop: 6 }}>
          <a className="obtn obtn--ghost obtn--xs" href={floorUrl} target="_blank">Shop floor sheet ↗</a>
          <CopyButton text={floorUrl} label="Copy floor link" />
          <details className="menu">
            <summary className="obtn obtn--ghost obtn--xs">Inspection report PDF</summary>
            <form action={`/ops/jobs/${jobId}/qc/pdf`} method="get" target="_blank" className="menu__pop menu__pop--wide">
              <span className="olabel">For the customer: choose what they see</span>
              <label className="check"><input type="checkbox" name="photos" value="1" defaultChecked /><span>Photos</span></label>
              <label className="check"><input type="checkbox" name="history" value="1" /><span>Corrections, holds and earlier rounds (failed pieces)</span></label>
              <label className="check"><input type="checkbox" name="internal" value="1" /><span>Internal copy: shop name, who measured, full log</span></label>
              <button className="obtn obtn--accent">Make the PDF</button>
            </form>
          </details>
        </div>
        <p className="small" style={{ margin: "8px 0 0" }}>
          Parts are at: {qc.location ? <><b>{qc.location}</b> <span className="muted">· {whoQc(qc.locationBy ?? "")} {ago(qc.locationAt)}</span></> : <span className="muted">not recorded yet</span>}
        </p>
      </div>

      {openHolds.map((h) => (
        <div className="req qcp__hold" key={h.id}>
          <div className="req__top">
            <div>
              <b>Quality hold</b> <span className="muted">· {h.source === "reading" ? "out-of-tolerance reading" : h.source === "office" ? "reported by the shop office" : "reported from the floor"}</span>
              <div className="req__sub"><span className="muted">{whoQc(h.openedBy)} · {fmtDateTime(h.openedAt)}{h.source === "reading" ? (h.reportedAt ? " · floor confirmed it's real" : " · floor hasn't confirmed yet; it lifts itself if they fix a typo") : ""}</span></div>
            </div>
          </div>
          <p className="req__notes">{h.problem}</p>
          <div className="qcp__decide">
            {(["remake", "rework", "remeasure"] as const).map((d) => (
              <form key={d} action={qcDecideAction.bind(null, jobId, h.id)} className="qcp__dform">
                <input type="hidden" name="decision" value={d} />
                <input name="note" className="input" placeholder="Note to the shop (optional)" />
                <button className="obtn obtn--ghost obtn--xs">{DECISIONS[d].split(":")[0]}</button>
              </form>
            ))}
            <form action={qcDecideAction.bind(null, jobId, h.id)} className="qcp__dform">
              <input type="hidden" name="decision" value="accept" />
              <input name="customerOk" className="input" required placeholder="Customer OK: who, how, when (e.g. Sam Lee, phone, Dec 15)" />
              <input name="note" className="input" placeholder="Note (optional)" />
              <button className="obtn obtn--accent obtn--xs">Accept as is</button>
            </form>
          </div>
          <p className="muted small" style={{ margin: "6px 0 0" }}>Remake and rework start a new round on the floor sheet; the failed readings stay on record. Accept only after the customer agreed.</p>
        </div>
      ))}

      <div className="qcp__parts">
        {parts.map((p) => {
          const checks = q.checks.filter((c) => c.partId === p.id).sort((a, b) => a.idx - b.idx);
          return (
            <div className="qcp__part" key={p.id}>
              <b className="qcp__ptitle"><span className="mono muted">{p.idx}.</span> {p.name} <span className="muted">· {p.quantity.toLocaleString()} pcs · {p.thickness}</span></b>
              <div className="otable-wrap">
                <table className="otable qcp__table">
                  <thead><tr><th></th><th>Check</th><th className="num">Target</th><th className="num">Tolerance</th>{labels.map((l) => <th key={l} className="num">{l}</th>)}<th></th></tr></thead>
                  <tbody>
                    {checks.map((c, i) => (
                      <tr key={c.id}>
                        <td className="mono">{letter(i)}</td>
                        <td>{c.label}{c.rev > 1 && <span className="muted small"> rev {c.rev}</span>}{c.how && <div className="muted small">{c.how}</div>}</td>
                        <td className="num mono">{fmtVal(c.nominal, u)} {u}</td>
                        <td className="num mono">{fmtTol(c, u)}</td>
                        {labels.map((_, si) => {
                          const cell = q.cells.get(`${c.id}:${si + 1}`);
                          const r = cell?.reading;
                          return (
                            <td key={si} className={`num mono qcp__cell${r ? ` qc-${r.result}` : ""}`} title={cell?.history.length ? `Corrected from ${cell.history.map((h) => fmtVal(h.value ?? 0, u)).join(", ")}` : undefined}>
                              {r ? <>{fmtVal(r.value ?? 0, u)} <i>{MARK[r.result]}</i>{cell!.history.length > 0 && <sup>*</sup>}</> : <span className="muted">—</span>}
                            </td>
                          );
                        })}
                        <td>
                          <details className="menu">
                            <summary className="mini-link">Edit</summary>
                            <form action={qcCheckAction.bind(null, jobId)} className="menu__pop menu__pop--wide">
                              <input type="hidden" name="op" value="revise" /><input type="hidden" name="checkId" value={c.id} />
                              <CheckFields u={u} c={c} />
                              {readingsByCheck(c.id) && <p className="muted small" style={{ margin: 0 }}>Readings exist, so this saves as revision {c.rev + 1} and the shop measures it again.</p>}
                              <button className="obtn obtn--accent">Save check</button>
                            </form>
                            <form action={qcCheckAction.bind(null, jobId)} className="menu__pop" style={{ marginTop: 4 }}>
                              <input type="hidden" name="op" value="remove" /><input type="hidden" name="checkId" value={c.id} />
                              <button className="obtn obtn--ghost obtn--xs">Remove check</button>
                            </form>
                          </details>
                        </td>
                      </tr>
                    ))}
                    {!checks.length && <tr><td colSpan={5 + labels.length} className="muted">No checks. Add one, e.g. a hole diameter or slot width from the drawing.</td></tr>}
                  </tbody>
                </table>
              </div>
              <details className="dbrief__show">
                <summary className="mini-link">Add a check to part {p.idx}</summary>
                <form action={qcCheckAction.bind(null, jobId)} className="qcp__add">
                  <input type="hidden" name="op" value="add" /><input type="hidden" name="partId" value={p.id} />
                  <CheckFields u={u} />
                  <button className="obtn obtn--accent obtn--xs">Add check</button>
                </form>
              </details>
            </div>
          );
        })}
      </div>

      <form action={qcSettingsAction.bind(null, jobId)} className="inline-form" style={{ marginTop: 10 }}>
        <span className="muted small">Pieces measured per part</span>
        <input name="samples" className="input" type="number" min={1} max={10} defaultValue={qc.samples} style={{ width: 70 }} />
        <span className="muted small">Unit</span>
        <select name="unit" className="select" defaultValue={u} style={{ width: "auto" }} disabled={q.readings.length > 0}><option value="mm">mm</option><option value="in">inches</option></select>
        {q.readings.length > 0 && <input type="hidden" name="unit" value={u} />}
        <button className="obtn obtn--ghost obtn--xs">Save</button>
      </form>

      {photos.length > 0 && (
        <div className="qcp__photos">
          {photos.map((ph, i) => (
            <a key={ph.url} href={ph.url} target="_blank">
              {ph.image ? <img src={ph.url} alt="" loading="lazy" /> : <span>{ph.name}</span>}
              <em>{STAGES.find((s) => s.key === q.photos[i].stage)?.label} · round {q.photos[i].round}</em>
            </a>
          ))}
        </div>
      )}

      {closed.length > 0 && (
        <details className="dbrief__show">
          <summary className="mini-link">Closed holds ({closed.length})</summary>
          <ul className="qcp__closed">
            {closed.map((h) => <li key={h.id}><b>{DECISIONS[h.decision!]}</b> · {h.problem}{h.customerOk && <> · customer OK: {h.customerOk}</>}{h.decisionNote && <> · “{h.decisionNote}”</>} <span className="muted small">{whoQc(h.decidedBy ?? "")} {fmtDateTime(h.decidedAt)}</span></li>)}
          </ul>
        </details>
      )}
      <details className="dbrief__show">
        <summary className="mini-link">Full QC record ({q.log.length}) · permanent, nothing can be edited</summary>
        <ol className="tl">{q.log.map((l) => <li key={l.id}><span className="tl__when">{fmtDateTime(l.at)} · {whoQc(l.actor)}{l.round ? ` · round ${l.round}` : ""}</span><span>{l.message}</span></li>)}</ol>
      </details>
    </section>
  );
}

function CheckFields({ u, c }: { u: string; c?: { label: string; how: string | null; nominal: number; tolMinus: number; tolPlus: number; exact: number } }) {
  const d = u === "in" ? { tol: 0.01, exact: 0.001 } : { tol: 0.25, exact: 0.02 };
  return (
    <div className="grid g-2">
      <label className="field"><span>Check</span><input name="label" className="input" required defaultValue={c?.label ?? ""} placeholder="e.g. Hole diameter (4×)" /></label>
      <label className="field"><span>How / where</span><input name="how" className="input" defaultValue={c?.how ?? ""} placeholder="e.g. Pin gauge, all four holes" /></label>
      <label className="field"><span>Target ({u})</span><input name="nominal" className="input" inputMode="decimal" required defaultValue={c?.nominal ?? ""} /></label>
      <label className="field"><span>Exact within ± ({u})</span><input name="exact" className="input" inputMode="decimal" required defaultValue={c?.exact ?? d.exact} /></label>
      <label className="field"><span>Tolerance − ({u})</span><input name="tolMinus" className="input" inputMode="decimal" required defaultValue={c?.tolMinus ?? d.tol} /></label>
      <label className="field"><span>Tolerance + ({u})</span><input name="tolPlus" className="input" inputMode="decimal" required defaultValue={c?.tolPlus ?? d.tol} /></label>
    </div>
  );
}
