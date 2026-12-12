"use client";
import { useState } from "react";
import { money, toCents } from "@/lib/money";

type Part = { id: string; idx: number; name: string; qty: number; spec: string };

export function ShopQuoteForm({ action, parts, initial, terms, update }: {
  action: (fd: FormData) => void;
  parts: Part[];
  initial: { lines: { partId: string; unitCents: number }[]; extraCents: number; leadDays: number | null; notes: string };
  terms: string[];
  update: boolean;
}) {
  const [unit, setUnit] = useState<Record<string, string>>(() =>
    Object.fromEntries(parts.map((p) => {
      const l = initial.lines.find((x) => x.partId === p.id);
      return [p.id, l ? (l.unitCents / 100).toFixed(2) : ""];
    })),
  );
  const [extra, setExtra] = useState(initial.extraCents ? (initial.extraCents / 100).toFixed(2) : "");
  const c = (v: string) => Math.max(0, toCents(v || "0") || 0);
  const total = parts.reduce((s, p) => s + c(unit[p.id]) * p.qty, 0) + c(extra);

  return (
    <form action={action} className="sq">
      <div className="sq__lines">
        {parts.map((p) => (
          <div className="sq__line" key={p.id}>
            <div><b>P{p.idx}. {p.name}</b><span>{p.qty.toLocaleString()} pcs · {p.spec}</span></div>
            <label className="field"><span>Unit price $</span>
              <input name={`unit_${p.id}`} className="input" inputMode="decimal" required value={unit[p.id]} onChange={(e) => setUnit({ ...unit, [p.id]: e.target.value })} aria-label={`Unit price for ${p.name}`} />
            </label>
            <output>{money(c(unit[p.id]) * p.qty)}</output>
          </div>
        ))}
      </div>
      <div className="grid g-3">
        <label className="field"><span>Setup / extras $ (optional)</span><input name="extra" className="input" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
        <label className="field"><span>Lead time (working days)</span><input name="lead" className="input" inputMode="numeric" required defaultValue={initial.leadDays ?? ""} /></label>
        <div className="field"><span>Your total, before HST</span><div className="sq__total" aria-live="polite"><span /> {money(total)}</div></div>
      </div>
      <label className="field"><span>Notes (optional)</span><textarea name="notes" className="textarea" style={{ minHeight: 80 }} defaultValue={initial.notes} placeholder="Material assumptions, nesting notes, anything we should know" /></label>
      <ul className="hint" style={{ margin: 0, paddingLeft: 18 }}>{terms.map((t) => <li key={t}>{t}</li>)}</ul>
      <button className="btn btn--accent">{update ? "Update my price" : "Send my price"}</button>
    </form>
  );
}
