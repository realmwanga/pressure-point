"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addByHandAction, sendOneAction, sendTestAction, type AddState, type SendState } from "./actions";

function Busy({ idle, busy, cls = "obtn obtn--accent" }: { idle: string; busy: string; cls?: string }) {
  const { pending } = useFormStatus();
  return <button className={cls} disabled={pending} aria-busy={pending}>{pending ? busy : idle}</button>;
}

/** Send one approved email from the connected mailbox, right here. */
export function SendOne({ id, from, ready }: { id: string; from: string; ready: boolean }) {
  const [state, act] = useActionState<SendState, FormData>(sendOneAction, null);
  return (
    <form action={act} className="osendone">
      <input type="hidden" name="id" value={id} />
      {state?.ok ? null : ready ? <Busy idle={`Send from ${from}`} busy="Sending…" cls="obtn obtn--accent obtn--xs" /> : <button className="obtn obtn--accent obtn--xs" disabled title="Add the mailing address first">Send from {from}</button>}
      {state?.msg && <span className={`small ${state.ok ? "osent-ok" : "ofind__err"}`}>{state.ok ? "✓ " : ""}{state.msg}</span>}
    </form>
  );
}

export function SendTest() {
  const [state, act] = useActionState<SendState, FormData>(sendTestAction, null);
  return (
    <form action={act} className="osendone">
      <Busy idle="Send me a test" busy="Sending…" cls="obtn obtn--ghost obtn--xs" />
      {state?.msg && <span className={`small ${state.ok ? "" : "ofind__err"}`}>{state.msg}</span>}
    </form>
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

/** Add a business you found yourself. Only the name and email are required. */
export function AddByHand() {
  const [state, act] = useActionState<AddState, FormData>(addByHandAction, null);
  return (
    <form action={act} key={state?.ok ? state.n : "form"} className="card oadd">
      <span className="olabel">Add a business</span>
      <div className="oadd__grid">
        <label className="field"><span>Business name *</span><input name="company" className="input" required maxLength={200} /></label>
        <label className="field"><span>Email *</span><input name="email" type="email" className="input" required /></label>
        <label className="field"><span>Contact person</span><input name="contactName" className="input" maxLength={120} /></label>
        <label className="field"><span>Phone</span><input name="phone" type="tel" className="input" maxLength={40} /></label>
        <label className="field"><span>Shop or buyer</span>
          <select name="kind" className="input" defaultValue="buyer">
            <option value="buyer">Buyer (needs parts cut)</option>
            <option value="shop">Shop (has a laser)</option>
          </select>
        </label>
        <label className="field"><span>Page where you found the email</span><input name="sourceUrl" className="input" placeholder="Optional: their contact page" /></label>
      </div>
      <div className="oprospect__actions">
        <Busy idle="Add" busy="Checking…" />
        {state?.msg ? <span className={`small ${state.ok ? "" : "ofind__err"}`}>{state.msg}</span>
          : <span className="small muted">Only use an email the business publishes itself (website, sign, card), and keep the page if you can: it&rsquo;s your proof under CASL.</span>}
      </div>
    </form>
  );
}
