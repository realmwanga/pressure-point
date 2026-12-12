"use client";
import { useEffect, useRef, useState } from "react";
import type { MaterialKey } from "@/db/schema";
import {
  BEDS, DELIVERS, EXTRAS, HOURS, LASER_KW, LASER_TYPES, MATERIAL_ROWS, MAX_THICKNESS, PAYOUT, SHOP_DEAL, STOCK, TURNAROUND,
} from "@/lib/shop-profile";
import { site } from "@/lib/site";

export type JoinValues = {
  company: string; city: string; contactName: string; phone: string; email: string;
  laserType: string; laserKw: string; laserBed: string; laserMore: string;
  maxThickness: Partial<Record<MaterialKey, string>>;
  extras: string[]; stock: string; hours: string; turnaround: string; delivers: string;
  payoutMethod: string; payoutTo: string; legalName: string; hstNumber: string;
};

const EMPTY: JoinValues = {
  company: "", city: "", contactName: "", phone: "", email: "",
  laserType: "", laserKw: "", laserBed: "", laserMore: "", maxThickness: {},
  extras: [], stock: "", hours: "", turnaround: "", delivers: "",
  payoutMethod: "", payoutTo: "", legalName: "", hstNumber: "",
};

type Step = { key: string; title: string; lead?: string; check?: (v: JoinValues) => string | null };

const STEPS: Step[] = [
  { key: "shop", title: "Your shop", check: (v) => (!v.company.trim() ? "What’s the shop called?" : v.city.trim().length < 2 ? "Which town are you in?" : null) },
  {
    key: "you", title: "Who do we text?", lead: "New jobs come to this phone as a text with a link. No app, no password.",
    check: (v) =>
      v.contactName.trim().length < 2 ? "Your name, please." :
      v.phone.replace(/\D/g, "").length < 10 ? "Mobile number with area code." :
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? "Check the email address." : null,
  },
  { key: "laser", title: "Your laser", lead: "Your main machine. Add others at the bottom.", check: (v) => (!v.laserType ? "Fiber or CO2?" : !v.laserBed ? "Pick a bed size." : null) },
  {
    key: "thick", title: "How thick can you cut?", lead: "Thickest you’re happy to run, for each material.",
    check: (v) => (Object.values(v.maxThickness).some((x) => x && x !== "No") ? null : "Pick at least one material."),
  },
  { key: "extras", title: "What else do you do?", lead: "Tap all that apply. Skip if it’s laser only." },
  { key: "busy", title: "How much room do you have?", lead: "Rough is fine. You can pause any time from your shop page." },
  { key: "paid", title: "Getting paid", lead: "We write your invoice for you, so we need these details. You can fill them in later." },
  { key: "deal", title: "The deal" },
];

function Opts<T extends string>({ name, options, value, onPick, cols, left }: { name: string; options: readonly T[]; value: string; onPick: (v: T) => void; cols?: 2; left?: boolean }) {
  return (
    <div className={`opts${cols === 2 ? " opts--2" : ""}${left ? " opts--left" : ""}`} role="radiogroup">
      {options.map((o) => (
        <label className="opt" key={o}>
          <input type="radio" name={name} checked={value === o} onChange={() => onPick(o)} />
          <span>{o}</span>
        </label>
      ))}
    </div>
  );
}

export function JoinWizard({ initial, token, startAt = 0 }: { initial?: Partial<JoinValues>; token?: string; startAt?: number }) {
  const editing = Boolean(token);
  // Payout details are collected when a shop is set up for its first job, not at sign-up. Shops can still add them on their own page.
  const steps = editing ? STEPS.filter((s) => s.key !== "deal") : STEPS.filter((s) => s.key !== "paid");
  const [v, setV] = useState<JoinValues>({ ...EMPTY, ...initial });
  const [i, setI] = useState(startAt);
  const [err, setErr] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [startedAt, setStartedAt] = useState(0);
  const [hp, setHp] = useState("");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setStartedAt(Date.now()); }, []);
  useEffect(() => { top.current?.scrollIntoView({ block: "start" }); }, [i, state]);

  const set = <K extends keyof JoinValues>(k: K, x: JoinValues[K]) => { setV((o) => ({ ...o, [k]: x })); setErr(""); };
  const text = (k: keyof JoinValues) => ({ value: v[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never) });
  const step = steps[i];
  const last = i === steps.length - 1;

  async function submit() {
    setState("sending");
    try {
      const res = await fetch("/api/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, maxThickness: Object.fromEntries(Object.entries(v.maxThickness).filter(([, x]) => x)), startedAt, hp, agree: !editing, token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const first = Object.values((body.fields ?? {}) as Record<string, string[]>)[0]?.[0];
        throw new Error(first ? `${first}.` : body.error || "Something went wrong.");
      }
      if (editing) { window.location.href = `/shop/${token}?saved=1`; return; }
      setState("done");
    } catch (e) {
      setErr(`${(e as Error).message} If it keeps happening, email ${site.email}.`);
      setState("idle");
    }
  }

  function next() {
    const problem = step.check?.(v);
    if (problem) return setErr(problem);
    if (last) return submit();
    setI(i + 1);
  }

  if (state === "done")
    return (
      <div ref={top} className="wz">
        <div className="bigcheck" aria-hidden="true">✓</div>
        <h1 className="sx-h">Thanks, {v.contactName.split(" ")[0]}.</h1>
        <p className="sx-lead">We’ll call you within one working day to say hello and switch {v.company} on.</p>
        <p className="sx-lead">We’ve emailed you a link to your shop page. Your jobs will show up there.</p>
      </div>
    );

  return (
    <div ref={top} className="wz" style={{ scrollMarginTop: 80 }}>
      <input className="hp" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
      <div className="wz__bar">
        <button type="button" className="wz__back" onClick={() => { setErr(""); setI(i - 1); }} disabled={i === 0} aria-label="Back">←</button>
        <div className="wz__prog" aria-hidden="true">{steps.map((s, n) => <i key={s.key} className={n <= i ? "on" : ""} />)}</div>
        <span className="wz__n">{i + 1} / {steps.length}</span>
      </div>

      <h1 className="sx-h">{step.title}</h1>
      {step.lead && <p className="sx-lead">{step.lead}</p>}
      {i === 0 && !editing && (
        <p className="sx-lead">
          Free to join. Jobs come to your phone by text, you set the price, and we pay you within 7 days.{" "}
          <a href="/partners">See how it works</a>
        </p>
      )}

      <form onSubmit={(e) => { e.preventDefault(); next(); }} noValidate>
        {step.key === "shop" && (
          <div className="wz__fields">
            <label className="field"><span>Shop name</span><input className="input" autoComplete="organization" autoFocus {...text("company")} /></label>
            <label className="field"><span>Town</span><input className="input" autoComplete="address-level2" placeholder="e.g. Elmira" {...text("city")} /></label>
          </div>
        )}

        {step.key === "you" && (
          <div className="wz__fields">
            <label className="field"><span>Your name</span><input className="input" autoComplete="name" autoFocus {...text("contactName")} /></label>
            <label className="field"><span>Mobile</span><input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="519 555 0123" {...text("phone")} /></label>
            <label className="field"><span>Email</span><input className="input" type="email" inputMode="email" autoComplete="email" {...text("email")} /></label>
          </div>
        )}

        {step.key === "laser" && (
          <div className="wz__fields">
            <div className="qgroup"><span className="field-label">Type</span><Opts name="type" cols={2} options={LASER_TYPES} value={v.laserType} onPick={(x) => set("laserType", x)} /></div>
            <div className="qgroup"><span className="field-label">Power</span><Opts name="kw" cols={2} options={LASER_KW} value={v.laserKw} onPick={(x) => set("laserKw", x)} /></div>
            <div className="qgroup"><span className="field-label">Bed size</span><Opts name="bed" cols={2} options={BEDS.map((b) => b.label)} value={v.laserBed} onPick={(x) => set("laserBed", x)} /></div>
            <label className="field"><span>Other machines (optional)</span><textarea className="textarea" style={{ minHeight: 84 }} placeholder="e.g. 2nd laser 4 kW 5×10, 175T press brake" {...text("laserMore")} /></label>
          </div>
        )}

        {step.key === "thick" && (
          <div className="mt">
            {MATERIAL_ROWS.map((r) => (
              <div className="mt__row" key={r.key}>
                <b>{r.label}</b>
                <div className="opts mt__opts" role="radiogroup" aria-label={r.label}>
                  {MAX_THICKNESS.map((t) => (
                    <label className="opt" key={t.label}>
                      <input type="radio" name={`t-${r.key}`} checked={v.maxThickness[r.key] === t.label} onChange={() => set("maxThickness", { ...v.maxThickness, [r.key]: t.label })} />
                      <span>{t.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {step.key === "extras" && (
          <div className="wz__fields">
            <div className="opts opts--left">
              {EXTRAS.map((x) => (
                <label className="opt" key={x}>
                  <input type="checkbox" checked={v.extras.includes(x)} onChange={() => set("extras", v.extras.includes(x) ? v.extras.filter((y) => y !== x) : [...v.extras, x])} />
                  <span>{x}</span>
                </label>
              ))}
            </div>
            <div className="qgroup"><span className="field-label">Material on hand</span><Opts name="stock" left options={STOCK} value={v.stock} onPick={(x) => set("stock", x)} /></div>
          </div>
        )}

        {step.key === "busy" && (
          <div className="wz__fields">
            <div className="qgroup"><span className="field-label">Open laser time</span><Opts name="hours" left options={HOURS} value={v.hours} onPick={(x) => set("hours", x)} /></div>
            <div className="qgroup"><span className="field-label">Usual turnaround on a small job</span><Opts name="turn" left options={TURNAROUND} value={v.turnaround} onPick={(x) => set("turnaround", x)} /></div>
            <div className="qgroup"><span className="field-label">Delivery</span><Opts name="del" left options={DELIVERS} value={v.delivers} onPick={(x) => set("delivers", x)} /></div>
          </div>
        )}

        {step.key === "paid" && (
          <div className="wz__fields">
            <div className="qgroup"><span className="field-label">Pay me by</span><Opts name="pay" left options={PAYOUT} value={v.payoutMethod} onPick={(x) => set("payoutMethod", x)} /></div>
            {v.payoutMethod === "Interac e-Transfer" && (
              <label className="field"><span>E-transfer email</span><input className="input" type="email" inputMode="email" placeholder={v.email} {...text("payoutTo")} /></label>
            )}
            <label className="field"><span>Legal business name (for the invoice)</span><input className="input" placeholder={v.company} {...text("legalName")} /></label>
            <label className="field"><span>HST number (if you charge HST)</span><input className="input" placeholder="123456789 RT0001" {...text("hstNumber")} /></label>
            {v.payoutMethod === "Direct deposit" && <p className="hint">We’ll get your banking details on the phone. Never send them by text or email.</p>}
          </div>
        )}

        {step.key === "deal" && (
          <>
            <ul className="deal">
              {SHOP_DEAL.map(([b, s]) => <li key={b}><div><b>{b}</b><span>{s}</span></div></li>)}
            </ul>
            <p className="hint" style={{ marginTop: 14 }}>You can turn down any job. You can leave any time.</p>
          </>
        )}

        {err && <p className="wz__err" role="alert">{err}</p>}
        <div className="sx-actions">
          <button className="bb bb--accent" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : last ? (editing ? "Save" : "I agree, sign me up") : "Next →"}
          </button>
          {!step.check && !last && <button type="button" className="bb bb--ghost bb--sm" onClick={() => setI(i + 1)}>Skip</button>}
        </div>
      </form>
    </div>
  );
}
