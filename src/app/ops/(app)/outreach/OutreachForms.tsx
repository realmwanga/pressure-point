"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { findAction, sendNowAction, testAction, type FindState, type SendState } from "./actions";

type Seg = { key: string; label: string };

function Busy({ idle, busy, cls = "obtn obtn--accent" }: { idle: string; busy: string; cls?: string }) {
  const { pending } = useFormStatus();
  return <button className={cls} disabled={pending} aria-busy={pending}>{pending ? busy : idle}</button>;
}

export function FindForm({ segments, areas }: { segments: Record<"shop" | "buyer", Seg[]>; areas: string[] }) {
  const [state, act] = useActionState<FindState, FormData>(findAction, null);
  const [kind, setKind] = useState<"shop" | "buyer">("shop");
  const r = state?.result;
  return (
    <form action={act} className="card ofind">
      <span className="olabel">Find businesses now</span>
      <div className="ofind__row">
        <select name="kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as "shop" | "buyer")} aria-label="Who">
          <option value="shop">Shops (supply)</option>
          <option value="buyer">Buyers (demand)</option>
        </select>
        <select name="segment" className="input" aria-label="Kind of business" key={kind}>
          {segments[kind].map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <select name="area" className="input" aria-label="Where">
          {areas.map((a, i) => <option key={a} value={i}>{a}</option>)}
        </select>
        <Busy idle="Find up to 8" busy="Searching… about 2 minutes" />
      </div>
      {r && (
        <p className={`small ${r.error ? "ofind__err" : "muted"}`} style={{ margin: 0 }}>
          {r.error
            ? `Search failed: ${r.error}`
            : `${r.target.segment}, ${r.target.area.city}: ${r.added.length} added to review${r.rejected.length ? `, ${r.rejected.length} left out (${[...new Set(r.rejected.map((x) => x.reason))].slice(0, 3).join("; ")})` : ""}.${r.cost ? ` Cost ${r.cost}.` : ""}`}
        </p>
      )}
    </form>
  );
}

export function SendNow({ waiting, cap }: { waiting: number; cap: number }) {
  const [state, act] = useActionState<SendState, FormData>(sendNowAction, null);
  return (
    <form action={act} className="osend">
      <input type="hidden" name="limit" value={Math.min(waiting, cap)} />
      <Busy idle={`Send ${Math.min(waiting, cap)} now`} busy="Sending, a few seconds apart…" />
      {state?.msg && <span className={`small ${state.ok ? "" : "ofind__err"}`}>{state.msg}</span>}
    </form>
  );
}

export function TestButton({ id }: { id: string }) {
  const [state, act] = useActionState<SendState, FormData>(testAction, null);
  return (
    <>
      <button formAction={act} className="obtn obtn--ghost obtn--xs" data-id={id}>Email me a test</button>
      {state?.msg && <span className={`small ${state.ok ? "muted" : "ofind__err"}`}>{state.msg}</span>}
    </>
  );
}
