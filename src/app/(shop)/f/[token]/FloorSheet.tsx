"use client";
import { upload, uploadPresigned } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { UploadMode } from "@/lib/files";
import { safeFileName } from "@/lib/filename";
import { STAGES, classify, fmtTol, fmtVal, letter, limits, sampleLabels, type Result, type Unit } from "@/lib/qc-shared";
import { locationAction, photoAction, readingAction, reportAction } from "../actions";

type Check = { id: string; partId: string; idx: number; label: string; how: string | null; nominal: number; tolMinus: number; tolPlus: number; exact: number; rev: number };
export type FloorData = {
  token: string; ref: string; shopName: string; unit: Unit; samples: number; round: number; open: boolean; status: string;
  parts: { id: string; idx: number; name: string; qty: number; spec: string }[];
  checks: Check[];
  cells: Record<string, { value: number; result: string; corrected: boolean }>;
  holds: { id: string; problem: string; reported: boolean; source: string }[];
  decision: { label: string; note: string | null; at: string } | null;
  photos: { url: string; name: string; image: boolean; stage: string }[];
  location: { text: string; by: string; at: string } | null;
  log: { id: string; at: string; who: string; message: string }[];
  stats: { total: number; done: number; exact: number; ok: number; out: number; corrections: number; complete: boolean };
  uploadMode: UploadMode;
};

const MARK: Record<Result, string> = { exact: "✓✓", ok: "✓", out: "✗" };
const SAY: Record<Result, string> = { exact: "Exact", ok: "In tolerance", out: "OUT" };
const NAME_KEY = "ppqc-name";

type Alert =
  | { kind: "out"; holdId: string | null; check: Check; sample: number; value: number; partIdx: number }
  | { kind: "problem" };

/** The phone-first QC sheet for the shop floor (Point 4). */
export function FloorSheet({ d, previews }: { d: FloorData; previews: Record<string, ReactNode> }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(d.cells).map(([k, c]) => [k, fmtVal(c.value, d.unit)])));
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");
  const [alert, setAlert] = useState<Alert | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => { setName(localStorage.getItem(NAME_KEY) ?? ""); }, []);
  // A new round (remake / rework) or a voided reading: drop values the server no longer holds.
  const savedKeys = useRef<Set<string>>(new Set(Object.keys(d.cells)));
  const cellKeys = Object.keys(d.cells).sort().join("|");
  useEffect(() => {
    setVals((v) => {
      const next: Record<string, string> = {};
      for (const [k, s] of Object.entries(v)) {
        if (d.cells[k]) next[k] = s;
        else if (!savedKeys.current.has(k)) next[k] = s; // typed, not saved yet
      }
      return next;
    });
    for (const k of [...savedKeys.current]) if (!d.cells[k]) savedKeys.current.delete(k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.round, cellKeys]);

  const who = name.trim() || "Shop floor";
  const labels = sampleLabels(d.samples);
  const blocked = d.holds.length > 0;

  async function save(c: Check, sample: number) {
    const k = `${c.id}:${sample}`;
    const raw = (vals[k] ?? "").replace(",", ".").trim();
    if (!raw) return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return setErr("Type the reading as a number, like 120.05");
    if (d.cells[k] && Math.abs(d.cells[k].value - value) < 1e-9) return;
    setErr("");
    setSaving((s) => ({ ...s, [k]: true }));
    const r = await readingAction(d.token, { checkId: c.id, sample, value, name: who });
    setSaving((s) => ({ ...s, [k]: false }));
    if (!r.ok) return setErr(r.error);
    savedKeys.current.add(k);
    if (r.result === "out") setAlert({ kind: "out", holdId: r.holdId, check: c, sample, value, partIdx: d.parts.find((p) => p.id === c.partId)?.idx ?? 0 });
    router.refresh();
  }

  function remeasure(a: Extract<Alert, { kind: "out" }>) {
    setAlert(null);
    const el = inputs.current[`${a.check.id}:${a.sample}`];
    setTimeout(() => { el?.focus(); el?.select(); }, 50);
  }

  return (
    <>
      <p className="sx-ref">{d.ref}</p>
      <h1 className="sx-h" style={{ marginTop: 6 }}>Quality check</h1>
      <p className="sx-lead">Measure {d.samples === 1 ? "one piece" : `${d.samples} pieces`} of each part{d.samples === 3 ? ": the first, one from the middle and the last" : ""}. Type each reading. Green is good.</p>

      <label className="qcf__who">
        <span>Who’s measuring?</span>
        <input className="input" value={name} placeholder="Your first name" autoComplete="given-name"
          onChange={(e) => setName(e.target.value)} onBlur={() => localStorage.setItem(NAME_KEY, name.trim())} />
      </label>

      {blocked && (
        <div className="qcf__hold" role="alert">
          <b>QUALITY HOLD</b>
          <span>Don’t ship or mark these parts ready. Pressure Point is deciding what happens next. You’ll get an email.</span>
          <ul>{d.holds.map((h) => <li key={h.id}>{h.problem}{h.reported ? "" : " (not reported yet: re-measure if it was a typo)"}</li>)}</ul>
        </div>
      )}
      {!blocked && d.decision && (
        <div className="qcf__decision"><b>Pressure Point decided:</b> {d.decision.label}{d.decision.note ? `. ${d.decision.note}` : ""} <span>{d.decision.at}</span></div>
      )}
      {d.round > 1 && <div className="sx-note"><b>Round {d.round}.</b> Measure the new parts. Earlier readings are kept on record.</div>}
      {!d.open && <div className="sx-note">This job is past the shop. The sheet is read-only.</div>}

      <div className="qcf__prog" aria-label={`${d.stats.done} of ${d.stats.total} readings in`}>
        <div><b>{d.stats.done}</b> of {d.stats.total} readings in</div>
        <div className="qcf__bar"><i style={{ width: `${d.stats.total ? (d.stats.done / d.stats.total) * 100 : 0}%` }} /></div>
        <div className="qcf__legend"><span className="r-exact">✓✓ exact</span><span className="r-ok">✓ in tolerance</span><span className="r-out">✗ out</span></div>
      </div>
      {err && <div className="sx-banner" role="alert">{err}</div>}

      {d.parts.map((p) => {
        const checks = d.checks.filter((c) => c.partId === p.id).sort((a, b) => a.idx - b.idx);
        return (
          <section className="qcf__part" key={p.id}>
            <h2>Part {p.idx} <span>· {p.qty.toLocaleString()} pcs</span></h2>
            <p className="qcf__spec">{p.spec}</p>
            {previews[p.id] && <div className="qcf__pic">{previews[p.id]}</div>}
            {!checks.length && <p className="sx-note">No checks on this part. Pressure Point will add them.</p>}
            {checks.map((c, ci) => (
              <div className="qcf__check" key={c.id}>
                <div className="qcf__what">
                  <b><i>{letter(ci)}</i>{c.label}{c.rev > 1 && <em> rev {c.rev}</em>}</b>
                  <span className="qcf__target">{fmtVal(c.nominal, d.unit)} {d.unit} <small>{fmtTol(c, d.unit)}</small></span>
                  {c.how && <span className="qcf__how">{c.how}</span>}
                </div>
                <div className="qcf__cells" style={{ gridTemplateColumns: `repeat(${Math.min(d.samples, 3)}, 1fr)` }}>
                  {labels.map((l, si) => {
                    const k = `${c.id}:${si + 1}`;
                    const raw = (vals[k] ?? "").replace(",", ".").trim();
                    const live: Result | null = raw && Number.isFinite(Number(raw)) ? classify(c, Number(raw)) : null;
                    const cell = d.cells[k];
                    return (
                      <label key={k} className={`qcf__cell${live ? ` r-${live}` : ""}`}>
                        <span>{l}</span>
                        <input ref={(el) => { inputs.current[k] = el; }} className="input" inputMode="decimal" enterKeyHint="next" autoComplete="off"
                          disabled={!d.open} value={vals[k] ?? ""} placeholder="—" aria-label={`${letter(ci)} ${c.label}, ${l} piece, ${d.unit}`}
                          onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))}
                          onBlur={() => save(c, si + 1)}
                          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                        <em aria-live="polite">{saving[k] ? "saving…" : live ? <><b>{MARK[live]}</b> {SAY[live]}</> : ""}{cell?.corrected && !saving[k] ? " · corrected" : ""}</em>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        );
      })}

      <Photos d={d} who={who} />
      <Location d={d} who={who} />

      {d.open && <button type="button" className="bb bb--ghost" style={{ marginTop: 28 }} onClick={() => setAlert({ kind: "problem" })}>Report a problem</button>}

      <details className="sx-more">
        <summary>QC record ({d.log.length})</summary>
        <ol className="qcf__log">{d.log.map((l) => <li key={l.id}><span>{l.at} · {l.who}</span>{l.message}</li>)}</ol>
      </details>

      <p className="hint" style={{ marginTop: 22 }}>Readings go to your office and to Pressure Point. Specs can only be changed by Pressure Point. Questions about a spec: ask your office.</p>

      {alert && <AlertBox a={alert} d={d} who={who} onClose={() => setAlert(null)} onRemeasure={remeasure} onDone={() => { setAlert(null); router.refresh(); }} />}
    </>
  );
}

function AlertBox({ a, d, who, onClose, onRemeasure, onDone }: {
  a: Alert; d: FloorData; who: string; onClose: () => void; onRemeasure: (a: Extract<Alert, { kind: "out" }>) => void; onDone: () => void;
}) {
  const [step, setStep] = useState<"ask" | "report">(a.kind === "out" ? "ask" : "report");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function send() {
    if (a.kind === "problem" && !text.trim()) return setErr("Say what the problem is.");
    setBusy(true);
    const r = await reportAction(d.token, { holdId: a.kind === "out" ? a.holdId : null, problem: text, name: who });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    onDone();
  }
  return (
    <div className="qcf__modal" role="alertdialog" aria-modal="true" aria-labelledby="qcf-alert-h">
      <div className={`qcf__box${a.kind === "out" ? " qcf__box--out" : ""}`}>
        {a.kind === "out" ? (
          <>
            <div className="qcf__x">✗</div>
            <h2 id="qcf-alert-h">Out of tolerance</h2>
            <p><b>Part {a.partIdx} · {a.check.label}</b>, {sampleLabels(d.samples)[a.sample - 1].toLowerCase()} piece</p>
            <p className="qcf__big">{fmtVal(a.value, d.unit)} {d.unit}</p>
            <p>Allowed: {limits(a.check, d.unit)}</p>
            <p className="qcf__small">This job is on hold until it’s sorted. If you misread or mistyped, measure again and fix the number. The first reading stays in the QC record.</p>
          </>
        ) : (
          <>
            <h2 id="qcf-alert-h">Report a problem</h2>
            <p className="qcf__small">Pressure Point gets it right away. The job goes on hold until they decide.</p>
          </>
        )}
        {step === "ask" && a.kind === "out" ? (
          <div className="qcf__btns">
            <button type="button" className="bb bb--accent" onClick={() => onRemeasure(a)} autoFocus>Re-measure, fix the number</button>
            <button type="button" className="bb bb--ghost" onClick={() => setStep("report")}>It’s really out: report it</button>
          </div>
        ) : (
          <div className="qcf__btns">
            <textarea className="textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus
              placeholder={a.kind === "out" ? "Optional: what happened? (e.g. whole batch is 0.5 long)" : "What's wrong? (e.g. wrong material on the skid)"} />
            {err && <p className="sx-banner">{err}</p>}
            <button type="button" className="bb bb--accent" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send to Pressure Point"}</button>
            <button type="button" className="bb bb--ghost bb--sm" onClick={a.kind === "out" ? () => setStep("ask") : onClose}>Back</button>
          </div>
        )}
      </div>
    </div>
  );
}

function uploadLocal(file: File, draftId: string) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", "qc");
  fd.append("draftId", draftId);
  return fetch("/api/upload-local", { method: "POST", body: fd }).then(async (r) => {
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error || "Upload failed");
    return { pathname: b.pathname as string };
  });
}

function Photos({ d, who }: { d: FloorData; who: string }) {
  const router = useRouter();
  const [stage, setStage] = useState<string>("first");
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  async function add(files: File[]) {
    setErr("");
    for (const f of files) {
      if (!/\.(jpe?g|png|heic)$/i.test(f.name)) { setErr(`${f.name}: photos only (JPG, PNG, HEIC).`); continue; }
      setBusy((n) => n + 1);
      try {
        const name = `${Math.random().toString(36).slice(2, 8)}-${safeFileName(f.name)}`;
        const file = new File([f], name, { type: f.type });
        const r = d.uploadMode === "local"
          ? await uploadLocal(file, d.token)
          : await (d.uploadMode === "presigned" ? uploadPresigned : upload)(`qc/${d.token}/${name}`, file, { access: "private", handleUploadUrl: "/api/upload" });
        const res = await photoAction(d.token, { stage: stage as "first", name: f.name, pathname: r.pathname, size: f.size, by: who });
        if (!res.ok) setErr(res.error);
      } catch (e) {
        setErr((e as Error).message || "Upload failed");
      }
      setBusy((n) => n - 1);
    }
    router.refresh();
  }
  return (
    <section className="sx-sec">
      <h2>Photos</h2>
      <div className="opts opts--2 qcf__stages">
        {STAGES.map((s) => <label className="opt" key={s.key}><input type="radio" name="stage" value={s.key} checked={stage === s.key} onChange={() => setStage(s.key)} /><span>{s.label}</span></label>)}
      </div>
      {d.open && (
        <label className="bb bb--accent" style={{ marginTop: 10 }}>
          {busy ? `Uploading ${busy}…` : "Take or add a photo"}
          <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        </label>
      )}
      {err && <p className="sx-banner">{err}</p>}
      {d.photos.length > 0 && (
        <div className="qcf__photos">
          {d.photos.map((p) => (
            <a key={p.url} href={p.url} target="_blank">
              {p.image ? <img src={p.url} alt={p.name} loading="lazy" /> : <span>{p.name}</span>}
              <em>{STAGES.find((s) => s.key === p.stage)?.label}</em>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function Location({ d, who }: { d: FloorData; who: string }) {
  const router = useRouter();
  const [text, setText] = useState(d.location?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    if (!text.trim()) return;
    setBusy(true);
    const r = await locationAction(d.token, { location: text, name: who });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    router.refresh();
  }
  return (
    <section className="sx-sec">
      <h2>Where are the finished parts?</h2>
      {d.location && <p className="qcf__loc"><b>{d.location.text}</b><span>{d.location.by} · {d.location.at}</span></p>}
      {d.open && (
        <div className="qcf__locform">
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Bay 3, rack B, blue skid" />
          <button type="button" className="bb bb--sm" disabled={busy || !text.trim() || text.trim() === d.location?.text} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div>
      )}
      {err && <p className="sx-banner">{err}</p>}
      <p className="hint">Pressure Point and FIND see this when booking the pickup, so the driver goes straight to them.</p>
    </section>
  );
}
