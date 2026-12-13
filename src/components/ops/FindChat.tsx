"use client";
import { useEffect, useRef, useState } from "react";

type Turn = { role: "user" | "assistant"; text: string };

const STARTERS = [
  "What needs my attention today?",
  "Who can cut 3/8 stainless this week?",
  "Which shops signed up and still need a call?",
  "Draft a text to the shop chasing the price on the newest job.",
];

const newChatId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

export function FindChat() {
  const [chatId, setChatId] = useState(newChatId);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns, busy]);

  async function ask(q: string) {
    const msg = q.trim();
    if (!msg || busy) return;
    const next: Turn[] = [...turns, { role: "user", text: msg }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const res = await fetch("/api/find", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: chatId, messages: next }) });
      const body = await res.json().catch(() => ({}));
      setTurns([...next, { role: "assistant", text: body.reply ?? body.error ?? "Something went wrong." }]);
    } catch {
      setTurns([...next, { role: "assistant", text: "Couldn't reach FIND. Check your connection." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="find">
      <div className="find__log" aria-live="polite">
        {turns.length === 0 && (
          <div className="find__starters">
            {STARTERS.map((s) => <button key={s} type="button" className="find__starter" onClick={() => ask(s)}>{s}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`find__msg find__msg--${t.role}`}>
            <span className="olabel">{t.role === "user" ? "You" : "FIND"}</span>
            <div className="find__text">{t.text}</div>
            {t.role === "assistant" && <button type="button" className="mini-link" onClick={() => navigator.clipboard.writeText(t.text)}>Copy</button>}
          </div>
        ))}
        {busy && <div className="find__msg find__msg--assistant"><span className="olabel">FIND</span><div className="find__text find__dots">Looking it up</div></div>}
        <div ref={end} />
      </div>
      <form className="find__bar" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <textarea className="textarea" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about jobs, shops, quotes… or ask for a draft text"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }} />
        <button className="obtn obtn--accent" disabled={busy || !text.trim()}>Ask</button>
        {turns.length > 0 && <button type="button" className="mini-link" disabled={busy} onClick={() => { setTurns([]); setChatId(newChatId()); }}>New chat</button>}
      </form>
    </div>
  );
}
