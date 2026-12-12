"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FindDraft } from "@/db/schema";
import { Arrow, Close } from "./Icons";

type Turn = { role: "user" | "assistant"; text: string; file?: string };
type Saved = { id: string; turns: Turn[]; draft: FindDraft | null; open: boolean };

const KEY = "pp-find-chat";
export const DRAFT_KEY = "pp-find-draft";

const STARTERS = [
  "I only have a sketch or photo",
  "Help me pick a material and thickness",
  "I need a replacement part cut",
  "How does pricing work?",
];

const newId = () => (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);

/** Open FIND from anywhere on the site: window.dispatchEvent(new CustomEvent("find:open", { detail: "optional first message" })). */
export function openFind(prompt?: string) {
  window.dispatchEvent(new CustomEvent("find:open", { detail: prompt }));
}

async function toPayload(file: File): Promise<{ name: string; type: string; data: string }> {
  const b64 = (blob: Blob) => new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = () => rej(new Error("read"));
    r.readAsDataURL(blob);
  });
  if (file.type === "application/pdf") {
    if (file.size > 3.5 * 1024 * 1024) throw new Error("That PDF is over 3.5 MB. Add it on the quote form instead, or send one page.");
    return { name: file.name, type: file.type, data: await b64(file) };
  }
  if (!file.type.startsWith("image/")) throw new Error("Send a photo (JPG, PNG) or a PDF. DXF and CAD files go on the quote form.");
  // Shrink photos so they upload fast on a phone: longest side 1600 px, JPEG.
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error("I couldn't open that image. Try a JPG or PNG.");
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw new Error("I couldn't read that image.");
  return { name: file.name.replace(/\.[^.]+$/, "") + ".jpg", type: "image/jpeg", data: await b64(blob) };
}

export function FindWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const [s, setS] = useState<Saved>({ id: "", turns: [], draft: null, open: false });
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
      setS(v?.id ? v : { id: newId(), turns: [], draft: null, open: false });
    } catch {
      setS({ id: newId(), turns: [], draft: null, open: false });
    }
  }, []);
  useEffect(() => { if (s.id) sessionStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  useEffect(() => { if (s.open) { end.current?.scrollIntoView({ block: "end" }); } }, [s.turns, busy, s.open]);
  useEffect(() => { document.documentElement.classList.toggle("find-open", s.open); }, [s.open]);

  const ask = useCallback(async (q: string, f?: File | null) => {
    const msg = q.trim() || (f ? "Here's my drawing." : "");
    if (!msg || busy) return;
    setErr("");
    let attachment;
    if (f) {
      try { attachment = await toPayload(f); } catch (e) { setErr((e as Error).message); return; }
    }
    const turns: Turn[] = [...s.turns, { role: "user", text: msg, ...(f ? { file: f.name } : {}) }];
    setS((v) => ({ ...v, turns, open: true }));
    setText("");
    setFile(null);
    setBusy(true);
    try {
      const res = await fetch("/api/find/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: s.id, page: pathname, messages: turns.map(({ role, text }) => ({ role, text })), attachment }),
      });
      const body = await res.json().catch(() => ({}));
      if (body.stop) setStopped(true);
      setS((v) => ({ ...v, turns: [...turns, { role: "assistant", text: body.reply ?? body.error ?? "Something went wrong. Try again." }], draft: body.draft ?? v.draft }));
    } catch {
      setS((v) => ({ ...v, turns: [...turns, { role: "assistant", text: "I couldn't connect. Check your signal and try again." }] }));
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }, [busy, s.turns, s.id, pathname]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<string | undefined>).detail;
      setS((v) => ({ ...v, open: true }));
      if (prompt) void ask(prompt);
      else setTimeout(() => input.current?.focus(), 50);
    };
    window.addEventListener("find:open", onOpen);
    return () => window.removeEventListener("find:open", onOpen);
  }, [ask]);

  function openRequest() {
    if (!s.draft) return;
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ chat: s.id, draft: s.draft }));
    setS((v) => ({ ...v, open: false }));
    if (pathname === "/rfq") window.dispatchEvent(new CustomEvent("find:draft"));
    else router.push("/rfq?from=find");
  }

  function restart() {
    setS({ id: newId(), turns: [], draft: null, open: true });
    setStopped(false);
    setErr("");
  }

  // FIND helps buyers. Pages written for shops don't show it.
  if (!s.id || pathname.startsWith("/partners") || pathname.startsWith("/shops")) return null;
  const close = () => setS((v) => ({ ...v, open: false }));

  return (
    <>
      {!s.open && (
        <button type="button" className="findw-launch" onClick={() => setS((v) => ({ ...v, open: true }))} aria-label="Ask FIND, our parts helper">
          <span className="findw-launch__dot" aria-hidden="true" />
          <span className="findw-launch__t">Ask FIND</span>
          <span className="findw-launch__s">Not sure what to send?</span>
        </button>
      )}
      {s.open && (
        <div className="findw" role="dialog" aria-label="FIND, laser parts helper">
          <header className="findw__head">
            <div>
              <b>FIND</b>
              <span>Laser parts helper</span>
              <small className="findw__human">I don&rsquo;t give prices. A person checks every drawing and sends one firm quote.</small>
            </div>
            <div className="findw__head-actions">
              {s.turns.length > 0 && <button type="button" className="findw__link" onClick={restart}>Start over</button>}
              <button type="button" className="findw__x" onClick={close} aria-label="Close"><Close size={16} /></button>
            </div>
          </header>

          <div className="findw__log" aria-live="polite">
            <div className="findw__msg findw__msg--assistant">
              <p>Hi, I&rsquo;m FIND. Tell me what you need cut, or send a photo or PDF of the drawing. I&rsquo;ll help you put together a request the team can quote.</p>
            </div>
            {s.turns.length === 0 && (
              <div className="findw__starters">
                {STARTERS.map((q) => <button key={q} type="button" onClick={() => ask(q)}>{q}</button>)}
              </div>
            )}
            {s.turns.map((t, i) => (
              <div key={i} className={`findw__msg findw__msg--${t.role}`}>
                {t.file && <span className="findw__file">Attached: {t.file}</span>}
                <p>{t.text}</p>
              </div>
            ))}
            {busy && <div className="findw__msg findw__msg--assistant findw__typing"><span /><span /><span /></div>}
            {s.draft && !busy && (
              <div className="findw__draft">
                <span className="findw__draft-k">Your request</span>
                <ul>
                  {s.draft.parts.map((p, i) => (
                    <li key={i}><b>{p.quantity} ×</b> {p.name}<small>{p.material} · {p.thickness}</small></li>
                  ))}
                </ul>
                {(s.draft.requiredBy || s.draft.dateFlexible) && <p className="findw__draft-m">Needed: {s.draft.requiredBy ? new Date(s.draft.requiredBy + "T12:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : "flexible"}</p>}
                <button type="button" className="findw__go" onClick={openRequest}>Open my request <Arrow /></button>
                <p className="findw__fine">Next you add your drawing files and press send. Nothing is ordered until you accept a quote.</p>
              </div>
            )}
            <div ref={end} />
          </div>

          <form className="findw__bar" onSubmit={(e) => { e.preventDefault(); void ask(text, file); }}>
            {err && <p className="findw__err">{err}</p>}
            {file && (
              <p className="findw__att">{file.name} <button type="button" onClick={() => setFile(null)} aria-label="Remove file"><Close size={10} /></button></p>
            )}
            <div className="findw__row">
              <button type="button" className="findw__clip" onClick={() => picker.current?.click()} disabled={busy || stopped} aria-label="Attach a photo or PDF of your drawing" title="Photo or PDF of your drawing">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.9-8.9a3.7 3.7 0 015.2 5.2l-8.9 8.9a1.8 1.8 0 01-2.6-2.6l8.3-8.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
              </button>
              <input ref={picker} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              <textarea
                ref={input} rows={1} value={text} disabled={stopped} maxLength={2000}
                placeholder={stopped ? "Chat ended. Use the quote form or start over." : "Type your question…"}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text, file); } }}
              />
              <button className="findw__send" disabled={busy || stopped || (!text.trim() && !file)} aria-label="Send"><Arrow /></button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

/** A button for server-rendered pages that opens FIND. */
export function AskFindButton({ children, prompt, className = "btn btn--ghost" }: { children: React.ReactNode; prompt?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => openFind(prompt)}>{children}</button>;
}
