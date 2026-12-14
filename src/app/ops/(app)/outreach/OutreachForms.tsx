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

/** Send one approved email yourself: open it in Gmail or your mail app, or copy it, then mark it sent. */
export function ManualSend({ to, subject, text, ready }: { to: string; subject: string; text: string; ready: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const q = (v: string) => encodeURIComponent(v);
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to)}&su=${q(subject)}&body=${q(text)}`;
  const mailto = `mailto:${to}?subject=${q(subject)}&body=${q(text)}`;
  const copy = async (what: string, v: string) => {
    try {
      await navigator.clipboard.writeText(v);
      setCopied(what);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied("Copy failed: select the text instead");
    }
  };
  if (!ready) return <span className="small ofind__err">Add the mailing address under Wording &amp; settings first.</span>;
  return (
    <span className="omanual">
      <a className="obtn obtn--accent obtn--xs" href={gmail} target="_blank" rel="noreferrer">Open in Gmail</a>
      <a className="obtn obtn--ghost obtn--xs" href={mailto}>Open in mail app</a>
      <button type="button" className="obtn obtn--ghost obtn--xs" onClick={() => copy("Address", to)}>Copy address</button>
      <button type="button" className="obtn obtn--ghost obtn--xs" onClick={() => copy("Subject", subject)}>Copy subject</button>
      <button type="button" className="obtn obtn--ghost obtn--xs" onClick={() => copy("Email", text)}>Copy email</button>
      {copied && <span className="small muted">{copied.includes("failed") ? copied : `${copied} copied`}</span>}
    </span>
  );
}
