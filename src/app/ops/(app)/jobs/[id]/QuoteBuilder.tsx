"use client";
import { useMemo, useState, useTransition } from "react";
import { money, toCents } from "@/lib/money";
import { price, type PricingSettings } from "@/lib/pricing";
import { saveQuoteAction } from "../../../actions";

type PartRow = { id: string; idx: number; name: string; quantity: number; material: string | null; thickness: string | null };
type Basis = { id: string; shop: string; lines: { partId: string; unitCents: number }[]; extraCents: number; leadDays: number | null; totalCents: number };
type Draft = {
  shopRequestId: string | null; markupBp: number; deliveryCostCents: number; deliveryCents: number; leadDays: number | null; note: string;
  lines: { partId: string | null; unitCostCents: number; unitCents: number; override?: boolean }[];
} | null;

const dollars = (c: number) => (c / 100).toFixed(2);

export function QuoteBuilder({ jobId, parts, bases, settings, draft, defaultBasis }: {
  jobId: string; parts: PartRow[]; bases: Basis[]; settings: PricingSettings; draft: Draft; defaultBasis: string | null;
}) {
  const [basisId, setBasisId] = useState<string | null>(draft?.shopRequestId ?? defaultBasis);
  const basis = bases.find((b) => b.id === basisId) ?? null;

  const initCost = (b: Basis | null) =>
    Object.fromEntries(parts.map((p) => [p.id, dollars(b?.lines.find((l) => l.partId === p.id)?.unitCents ?? draft?.lines.find((l) => l.partId === p.id)?.unitCostCents ?? 0)]));
  const [cost, setCost] = useState<Record<string, string>>(() => initCost(basis));
  const [override, setOverride] = useState<Record<string, string>>(() =>
    Object.fromEntries(parts.map((p) => {
      const l = draft?.lines.find((x) => x.partId === p.id && x.override);
      return [p.id, l ? dollars(l.unitCents) : ""];
    })),
  );
  const [markup, setMarkup] = useState(String(draft ? draft.markupBp / 100 : settings.markupPct));
  const [extra, setExtra] = useState(dollars(basis?.extraCents ?? 0));
  const [delCost, setDelCost] = useState(dollars(draft?.deliveryCostCents ?? 0));
  const [delPrice, setDelPrice] = useState(dollars(draft?.deliveryCents ?? settings.defaultDeliveryCents));
  const [lead, setLead] = useState(String(draft?.leadDays ?? (basis?.leadDays != null ? basis.leadDays + settings.bufferDays : "")));
  const [valid, setValid] = useState(String(settings.quoteValidDays));
  const [note, setNote] = useState(draft?.note ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");

  const pickBasis = (id: string) => {
    const b = bases.find((x) => x.id === id) ?? null;
    setBasisId(id);
    setCost(initCost(b));
    setExtra(dollars(b?.extraCents ?? 0));
    if (b?.leadDays != null) setLead(String(b.leadDays + settings.bufferDays));
  };

  const input = useMemo(() => ({
    lines: parts.map((p) => ({
      partId: p.id,
      label: `${p.name}${p.material ? ` · ${p.material}` : ""}${p.thickness ? ` · ${p.thickness}` : ""}`,
      qty: p.quantity,
      unitCostCents: Math.max(0, toCents(cost[p.id] || "0") || 0),
      overrideUnitCents: override[p.id] ? toCents(override[p.id]) : null,
    })),
    markupPct: Number(markup) || 0,
    extraCostCents: Math.max(0, toCents(extra || "0") || 0),
    deliveryCostCents: Math.max(0, toCents(delCost || "0") || 0),
    deliveryCents: Math.max(0, toCents(delPrice || "0") || 0),
  }), [parts, cost, override, markup, extra, delCost, delPrice]);
  const r = useMemo(() => price(input, settings), [input, settings]);
  const missing = input.lines.some((l) => !l.unitCostCents && l.overrideUnitCents == null);

  const submit = (send: boolean) => {
    setMsg("");
    start(async () => {
      try {
        await saveQuoteAction(jobId, {
          shopRequestId: basisId, markupPct: input.markupPct, lines: input.lines, extraCostCents: input.extraCostCents,
          deliveryCostCents: input.deliveryCostCents, deliveryCents: input.deliveryCents,
          leadDays: lead ? Number(lead) : null, validDays: Number(valid) || settings.quoteValidDays, note,
        }, send);
        setMsg(send ? "Quote sent to the customer." : "Draft saved.");
      } catch (e) {
        setMsg(`Couldn't save: ${(e as Error).message}`);
      }
    });
  };

  const marginTone = r.marginPct < 15 ? "err" : r.marginPct < 22 ? "warn" : "ok";

  return (
    <div className="qb">
      {bases.length > 0 && (
        <div className="qb__basis">
          <span className="olabel">Price from</span>
          <div className="qb__bases">
            {bases.map((b) => (
              <label key={b.id} className={`qb__b${basisId === b.id ? " on" : ""}`}>
                <input type="radio" name="basis" checked={basisId === b.id} onChange={() => pickBasis(b.id)} />
                <b>{b.shop}</b>
                <span>{money(b.totalCents)}{b.leadDays != null && ` · ${b.leadDays}d`}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <table className="otable qb__table">
        <thead>
          <tr><th>Part</th><th className="num">Qty</th><th className="num">Shop unit</th><th className="num">Our unit</th><th className="num">Override</th><th className="num">Line total</th></tr>
        </thead>
        <tbody>
          {parts.map((p, i) => {
            const l = r.lines[i];
            return (
              <tr key={p.id}>
                <td><span className="mono muted">{p.idx}.</span> {p.name}<div className="muted small">{[p.material, p.thickness].filter(Boolean).join(" · ")}</div></td>
                <td className="num">{p.quantity.toLocaleString()}</td>
                <td className="num"><input className="cell-input" inputMode="decimal" value={cost[p.id]} onChange={(e) => setCost({ ...cost, [p.id]: e.target.value })} aria-label={`Shop unit cost for ${p.name}`} /></td>
                <td className="num">{money(l.unitCents)}</td>
                <td className="num"><input className="cell-input" inputMode="decimal" placeholder="—" value={override[p.id]} onChange={(e) => setOverride({ ...override, [p.id]: e.target.value })} aria-label={`Override price for ${p.name}`} /></td>
                <td className="num"><b>{money(l.totalCents)}</b></td>
              </tr>
            );
          })}
          {input.extraCostCents > 0 && (
            <tr><td>Setup &amp; handling <span className="muted small">(shop extra)</span></td><td className="num">1</td><td className="num">{money(input.extraCostCents)}</td><td className="num">{money(r.lines[r.lines.length - 1].unitCents)}</td><td /><td className="num"><b>{money(r.lines[r.lines.length - 1].totalCents)}</b></td></tr>
          )}
          {r.minOrderCents > 0 && (
            <tr><td>Minimum order adjustment</td><td className="num">1</td><td /><td /><td /><td className="num"><b>{money(r.minOrderCents)}</b></td></tr>
          )}
        </tbody>
      </table>

      <div className="qb__grid">
        <label className="field"><span>Markup %</span><input className="input" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} /></label>
        <label className="field"><span>Shop extras $</span><input className="input" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
        <label className="field"><span>Delivery cost $</span><input className="input" inputMode="decimal" value={delCost} onChange={(e) => setDelCost(e.target.value)} /></label>
        <label className="field"><span>Delivery price $</span><input className="input" inputMode="decimal" value={delPrice} onChange={(e) => setDelPrice(e.target.value)} /></label>
        <label className="field"><span>Lead time (working days)</span><input className="input" inputMode="numeric" value={lead} onChange={(e) => setLead(e.target.value.replace(/\D/g, ""))} /></label>
        <label className="field"><span>Valid for (days)</span><input className="input" inputMode="numeric" value={valid} onChange={(e) => setValid(e.target.value.replace(/\D/g, ""))} /></label>
        <label className="field qb__note"><span>Note to customer</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Price includes deburring. Parts ship on one skid." /></label>
      </div>

      <div className="qb__sum">
        <div className="qb__totals">
          <div><span>Parts</span><b>{money(r.partsCents + r.minOrderCents)}</b></div>
          {r.deliveryCents > 0 && <div><span>Delivery</span><b>{money(r.deliveryCents)}</b></div>}
          <div><span>Subtotal</span><b>{money(r.subtotalCents)}</b></div>
          <div><span>HST {settings.taxPct}%</span><b>{money(r.taxCents)}</b></div>
          <div className="qb__total"><span>Customer total</span><b>{money(r.totalCents)}</b></div>
        </div>
        <div className={`qb__margin qb__margin--${marginTone}`}>
          <span className="olabel">Our margin</span>
          <b>{money(r.marginCents)}</b>
          <span>{r.marginPct.toFixed(1)}% of subtotal · cost {money(r.costCents)}</span>
          <span>Effective markup {r.effectiveMarkupPct.toFixed(1)}%{r.raisedForMinMargin && ` (raised to meet ${money(settings.minMarginCents)} minimum)`}</span>
        </div>
      </div>

      <div className="qb__actions">
        {missing && <span className="field-err">Every part needs a shop cost or an override price.</span>}
        {msg && <span className="qb__msg">{msg}</span>}
        <button type="button" className="obtn obtn--ghost" disabled={pending || missing} onClick={() => submit(false)}>Save draft</button>
        <button type="button" className="obtn obtn--accent" disabled={pending || missing} onClick={() => submit(true)}>
          {pending ? "Working…" : `Send ${money(r.totalCents)} quote to customer`}
        </button>
      </div>
    </div>
  );
}
