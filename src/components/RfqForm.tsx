"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DxfInfo } from "@/db/schema";
import { analyzeDxf, fmtMm } from "@/lib/dxf";
import { certificationOptions } from "@/lib/schemas";
import { site } from "@/lib/site";
import { FINISHES, MATERIALS, THICKNESSES } from "@/lib/status";
import type { FindDraft } from "@/db/schema";
import type { UploadMode } from "@/lib/files";
import { FileDrop, type FileItem } from "./FileDrop";
import { DRAFT_KEY } from "./FindWidget";
import { Arrow, Check, Close, Plus } from "./Icons";
import { PartPreview } from "./PartPreview";

type Part = { uid: string; name: string; quantity: string; breaks: string; material: string; thickness: string; finish: string; fileKey: string };
type Errors = Record<string, string | undefined>;
type Geo = { status: "reading" | "ok" | "error"; info?: DxfInfo; error?: string };

let uidN = 0;
const uid = () => `p${++uidN}`;
const emptyPart = (over: Partial<Part> = {}): Part => ({ uid: uid(), name: "", quantity: "", breaks: "", material: "", thickness: "", finish: FINISHES[0], fileKey: "", ...over });
const NOT_SURE = "Not sure (help me choose)";
const NON_DXF_PART = /\.(pdf|png|jpe?g|heic|dwg|step|stp|sldprt|x_t|x_b|iges|igs)$/i;
const stem = (n: string) => n.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();

const steps = [
  ["files", "Files"],
  ["parts", "Parts"],
  ["timing", "Timing & delivery"],
  ["extras", "Paperwork & NDA"],
  ["contact", "Contact"],
] as const;

export function RfqForm({ mode }: { mode: UploadMode }) {
  const [draftId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => setStartedAt(Date.now()), []);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [geo, setGeo] = useState<Record<string, Geo>>({});
  const [parts, setParts] = useState<Part[]>([]);
  const [certs, setCerts] = useState<string[]>([]);
  const [f, setF] = useState({
    notes: "", certNotes: "", requiredBy: "", dateFlexible: false, deliveryMethod: "delivery", deliveryAddress: "",
    nda: false, name: "", company: "", email: "", phone: "", role: "", referral: "", hp: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [formError, setFormError] = useState("");
  const [result, setResult] = useState<{ ref: string; token: string } | null>(null);
  const [findChat, setFindChat] = useState("");
  // "file": the usual parts list. "describe": no file yet, the buyer explains the part in words.
  const [start, setStart] = useState<"file" | "describe">("file");
  const [desc, setDesc] = useState({ text: "", quantity: "", material: NOT_SURE, thickness: NOT_SURE });

  // FIND (the chat helper) can fill this form in. Pick up its draft on arrival, or when it sends one while we're here.
  useEffect(() => {
    const load = () => {
      let saved: { chat: string; draft: FindDraft } | null = null;
      try { saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null"); } catch {}
      if (!saved?.draft?.parts?.length) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const d = saved.draft;
      setFindChat(saved.chat);
      setParts((ps) => [
        ...ps.filter((p) => p.fileKey),
        ...d.parts.map((p) => emptyPart({ name: p.name, quantity: String(p.quantity), material: p.material, thickness: p.thickness, finish: p.finish ?? FINISHES[0] })),
      ]);
      setF((v) => ({
        ...v,
        notes: d.notes ?? v.notes,
        requiredBy: d.requiredBy ?? v.requiredBy,
        dateFlexible: d.dateFlexible ?? (d.requiredBy ? false : v.dateFlexible),
        deliveryMethod: d.deliveryMethod ?? v.deliveryMethod,
        deliveryAddress: d.deliveryAddress ?? v.deliveryAddress,
        name: d.name ?? v.name, company: d.company ?? v.company, email: d.email ?? v.email, phone: d.phone ?? v.phone,
      }));
      requestAnimationFrame(() => document.querySelector(".rfq-find")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    load();
    window.addEventListener("find:draft", load);
    return () => window.removeEventListener("find:draft", load);
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((v) => ({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const setPart = (id: string, k: keyof Part, v: string) => setParts((ps) => ps.map((p) => (p.uid === id ? { ...p, [k]: v } : p)));

  // A DXF dropped on the form becomes a part line, drawn back to the buyer with its geometry.
  const onAdd = useCallback((key: string, file: File) => {
    if (!/\.dxf$/i.test(file.name)) {
      // PDFs, photos and CAD models become a part line too (no geometry preview).
      if (!NON_DXF_PART.test(file.name)) return;
      setParts((ps) => {
        const waiting = ps.findIndex((p) => p.name && !p.fileKey);
        if (waiting >= 0) return ps.map((p, i) => (i === waiting ? { ...p, fileKey: key } : p));
        const blank = ps.length === 1 && !ps[0].name && !ps[0].fileKey ? [] : ps;
        const last = blank[blank.length - 1];
        return [...blank, emptyPart({ name: stem(file.name), fileKey: key, material: last?.material ?? "", thickness: last?.thickness ?? "" })];
      });
      return;
    }
    setGeo((g) => ({ ...g, [key]: { status: "reading" } }));
    setParts((ps) => {
      // A part already described (by FIND or by hand) but with no file yet takes the first drawing dropped.
      const waiting = ps.findIndex((p) => p.name && !p.fileKey);
      if (waiting >= 0) return ps.map((p, i) => (i === waiting ? { ...p, fileKey: key } : p));
      const blank = ps.length === 1 && !ps[0].name && !ps[0].fileKey ? [] : ps;
      const last = blank[blank.length - 1];
      return [...blank, emptyPart({ name: stem(file.name), fileKey: key, material: last?.material ?? "", thickness: last?.thickness ?? "" })];
    });
    file.text()
      .then((txt) => setGeo((g) => ({ ...g, [key]: { status: "ok", info: analyzeDxf(txt) } })))
      .catch((e: Error) => setGeo((g) => ({ ...g, [key]: { status: "error", error: e.message } })));
  }, []);
  const onRemove = useCallback((key: string) => {
    setParts((ps) => ps.filter((p) => p.fileKey !== key));
    setGeo((g) => { const n = { ...g }; delete n[key]; return n; });
  }, []);

  useEffect(() => {
    if (parts.length === 0) setParts((ps) => (ps.length ? ps : [emptyPart()]));
  }, [parts.length]);

  const uploading = files.some((x) => x.status === "uploading");
  const ready = files.filter((x) => x.status === "done");
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const totals = useMemo(() => {
    let qty = 0, cut = 0;
    for (const p of parts) {
      const q = Number(p.quantity) || 0;
      qty += q;
      const g = geo[p.fileKey]?.info;
      if (g) cut += g.cutLength * q;
    }
    return { qty, cut };
  }, [parts, geo]);

  const applyAll = (k: "material" | "thickness", v: string) => setParts((ps) => ps.map((p) => ({ ...p, [k]: v })));

  function validate(): Errors {
    const e: Errors = {};
    if (start === "describe") {
      if (desc.text.trim().length < 15) e["desc.text"] = "Tell us a bit more: what is it, roughly how big, what it's for";
      if (!/^\d+$/.test(desc.quantity) || +desc.quantity < 1) e["desc.quantity"] = "How many?";
    } else parts.forEach((p, i) => {
      if (!p.name.trim()) e[`part.${i}.name`] = "Name or part number";
      if (!/^\d+$/.test(p.quantity) || +p.quantity < 1) e[`part.${i}.quantity`] = "Whole number";
      if (!p.material) e[`part.${i}.material`] = "Pick a material";
      if (!p.thickness) e[`part.${i}.thickness`] = "Pick a thickness";
    });
    if (!f.requiredBy && !f.dateFlexible) e.requiredBy = "Pick a date or tick flexible";
    if (f.deliveryMethod === "delivery" && f.deliveryAddress.trim().length < 4) e.deliveryAddress = "Where should we deliver?";
    if (f.name.trim().length < 2) e.name = "Your name";
    if (!f.company.trim()) e.company = "Company name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Valid email please";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError("A few fields need attention.");
      document.getElementById(`f-${Object.keys(e)[0].replace(/\./g, "-")}`)?.focus();
      return;
    }
    if (uploading) return setFormError("Hang on, files are still uploading.");
    if (files.some((x) => x.status === "error")) return setFormError("Remove the files that failed to upload, or add them again.");

    setState("sending");
    const pathOf = (key: string) => files.find((x) => x.key === key)?.pathname ?? "";
    try {
      const res = await fetch("/api/rfq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          draftId,
          startedAt,
          ...(findChat ? { findChat } : {}),
          certifications: certs,
          ...(start === "describe"
            ? {
                noDrawing: true,
                notes: `What they need (no drawing yet):\n${desc.text.trim()}${f.notes.trim() ? `\n\n${f.notes.trim()}` : ""}`,
                parts: [{ name: desc.text.trim().split(/[.\n]/)[0].slice(0, 80) || "Described part", quantity: Number(desc.quantity), breaks: "", material: desc.material, thickness: desc.thickness, finish: FINISHES[0], fileKey: "" }],
              }
            : { parts: parts.map((p) => ({ name: p.name, quantity: Number(p.quantity), breaks: p.breaks, material: p.material, thickness: p.thickness, finish: p.finish, fileKey: pathOf(p.fileKey) })) }),
          files: ready.map((x) => ({ name: x.name, pathname: x.pathname, size: x.size })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fe: Errors = {};
        // Map the server's field paths onto the fields on screen; anything we can't place is spelled out in the message.
        const loose: string[] = [];
        for (const { path, message } of (body.issues ?? []) as { path: string; message: string }[]) {
          const m = path.match(/^parts\.(\d+)\.(\w+)$/);
          const key = m ? (start === "describe" ? (m[2] === "quantity" ? "desc.quantity" : "desc.text") : `part.${m[1]}.${m[2]}`) : path;
          if (document.getElementById(`f-${key.replace(/\./g, "-")}`)) fe[key] ??= message;
          else loose.push(message);
        }
        setErrors(fe);
        throw new Error(loose.length ? `Please check: ${loose.join("; ")}.` : body.error || "Something went wrong.");
      }
      setResult(body);
      setState("done");
      requestAnimationFrame(() => document.querySelector(".rfq-done")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch (err) {
      setFormError(`${(err as Error).message} If it keeps happening, email ${site.email}.`);
      setState("idle");
    }
  }

  if (state === "done" && result) {
    return (
      <div className="rfq-done reg-marks">
        <p className="label"><span className="ok-dot"><Check size={12} /></span> Request received</p>
        <p className="rfq-done__ref">{result.ref}</p>
        <h2 className="h2">Thanks{f.name ? `, ${f.name.split(" ")[0]}` : ""}. It&rsquo;s with us.</h2>
        <p className="lead">
          A confirmation is on its way to <strong>{f.email}</strong>. We&rsquo;ll get your parts priced by the right shop and send one firm
          quote in {site.quoteTurnaround}{start === "describe" ? ", counted from when you approve your drawing. First, our SolidWorks designer will look at what you sent and we'll email you a price for the drawing" : ""}.{f.nda && " We'll send the NDA first, as you asked."}
        </p>
        <ol className="rfq-next">
          <li><span>20</span> We check your files and match the job to a shop</li>
          <li><span>30</span> You review and accept the quote online</li>
          <li><span>40</span> Follow every step on your tracking page</li>
        </ol>
        <div className="btn-row" style={{ marginTop: 32 }}>
          {result.token && <Link href={`/t/${result.token}`} className="btn btn--accent">Track this request <Arrow /></Link>}
          <button className="btn btn--ghost" onClick={() => location.reload()}>Send another</button>
        </div>
      </div>
    );
  }

  const err = (k: string) => (errors[k] ? <span className="field-err" id={`e-${k.replace(/\./g, "-")}`}>{errors[k]}</span> : null);
  const inv = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `e-${k.replace(/\./g, "-")}` } : {});

  return (
    <div className="rfq">
      <aside className="rfq__side">
        <div className="tblock">
          <div className="tblock__row tblock__row--head">
            <span>Laser RFQ</span>
            <span className="accent">PRESSURE POINT</span>
          </div>
          <div className="tblock__grid">
            <div><span>Date</span><b>{today}</b></div>
            <div><span>Parts</span><b>{parts.filter((p) => p.name).length}</b></div>
            <div><span>Total pcs</span><b>{totals.qty.toLocaleString()}</b></div>
            <div><span>Files</span><b>{ready.length}{uploading ? " +" : ""}</b></div>
            <div className="tblock__wide"><span>Total cut length</span><b>{totals.cut ? fmtMm(totals.cut) : "—"}</b></div>
          </div>
          <nav className="tblock__nav" aria-label="Form sections">
            {steps.map(([id, label], i) => (
              <a key={id} href={`#s-${id}`}><span>0{i + 1}</span>{label}</a>
            ))}
          </nav>
        </div>
        <p className="hint" style={{ marginTop: 16 }}>
          Prefer email? Send files to <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </aside>

      <form className="rfq__form" onSubmit={submit} noValidate>
        <input className="hp" tabIndex={-1} autoComplete="off" name="pp_x9_hidden" value={f.hp} onChange={set("hp")} aria-hidden="true" />

        {findChat && (
          <div className="rfq-find" role="status">
            <span className="rfq-find__dot" aria-hidden="true" />
            <div>
              <b>FIND filled this in for you.</b>
              <p>Add your drawing files below, check the details, then press send at the bottom.</p>
            </div>
          </div>
        )}

        <div className="rfq-start" role="radiogroup" aria-label="How do you want to start?">
          <button type="button" role="radio" aria-checked={start === "file"} className={`rfq-start__opt${start === "file" ? " on" : ""}`} onClick={() => setStart("file")}>
            <b>I have a file</b><span>DXF, CAD, PDF drawing or a photo</span>
          </button>
          <button type="button" role="radio" aria-checked={start === "describe"} className={`rfq-start__opt${start === "describe" ? " on" : ""}`} onClick={() => setStart("describe")}>
            <b>No file yet</b><span>Get a drawing made by our SolidWorks designer</span>
          </button>
        </div>

        {start === "describe" ? (
          <fieldset className="fs" id="s-files">
            <legend><span>01</span> What you need</legend>
            <p className="fs__intro">Describe the part and add a sketch or photo if you have one. Our SolidWorks designer reviews it and we email you a price for the drawing. You pay us, the designer draws it, and you approve the drawing before anything is cut. Then we quote the cutting. Not sure what to say? <button type="button" className="link-btn" onClick={() => window.dispatchEvent(new CustomEvent("find:open"))}>Ask FIND</button>.</p>
            <label className="field">
              <span>Describe the part <span className="req">*</span></span>
              <textarea id="f-desc-text" className="textarea" rows={5} value={desc.text} onChange={(e) => setDesc((d) => ({ ...d, text: e.target.value }))}
                placeholder="e.g. A flat steel plate about 6 x 8 inches with four 1/2 inch holes in the corners, for mounting a pump." {...inv("desc.text")} />
              {err("desc.text")}
            </label>
            <div className="grid g-part" style={{ marginTop: 16 }}>
              <label className="field">
                <span>How many <span className="req">*</span></span>
                <input id="f-desc-quantity" className="input" inputMode="numeric" value={desc.quantity} onChange={(e) => setDesc((d) => ({ ...d, quantity: e.target.value.replace(/[^\d]/g, "") }))} placeholder="e.g. 20" {...inv("desc.quantity")} />
                {err("desc.quantity")}
              </label>
              <label className="field span-2">
                <span>Material</span>
                <select className="select" value={desc.material} onChange={(e) => setDesc((d) => ({ ...d, material: e.target.value }))}>
                  {MATERIALS.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Thickness</span>
                <select className="select" value={desc.thickness} onChange={(e) => setDesc((d) => ({ ...d, thickness: e.target.value }))}>
                  {THICKNESSES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
            </div>
            <p className="fs__intro" style={{ marginTop: 24 }}>Got a sketch, photo or old part picture? Add it here. It&rsquo;s optional.</p>
            <FileDrop kind="rfq" draftId={draftId} mode={mode} items={files} setItems={setFiles} onAdd={onAdd} onRemove={onRemove}
              title="Add a photo or sketch (optional)" hint="Photos · PDF · any drawing" />
          </fieldset>
        ) : (
        <fieldset className="fs" id="s-files">
          <legend><span>01</span> Files</legend>
          <p className="fs__intro">Add a file for each part: a DXF, CAD file, PDF drawing or a photo. DXF files are read straight away and added to your parts list.</p>
          <FileDrop kind="rfq" draftId={draftId} mode={mode} items={files} setItems={setFiles} onAdd={onAdd} onRemove={onRemove}
            title="Drop your files here" hint="DXF · DWG · STEP · PDF · photos · ZIP" />
        </fieldset>
        )}

        <fieldset className="fs" id="s-parts" hidden={start === "describe"}>
          <legend><span>02</span> Parts</legend>
          <p className="fs__intro">Material, thickness and quantity for each part. Add &ldquo;also quote at&rdquo; for volume pricing.</p>
          <div className="parts">
            {parts.map((p, i) => {
              const g = p.fileKey ? geo[p.fileKey] : undefined;
              return (
                <div className={`part${g?.info ? " part--geo" : ""}`} key={p.uid}>
                  {g && (
                    <div className="part__geo">
                      {g.status === "reading" && <div className="part__reading mono">Reading DXF…</div>}
                      {g.status === "error" && <div className="part__geoerr">We couldn&rsquo;t read this DXF ({g.error}). That&rsquo;s fine, we&rsquo;ll open it by hand.</div>}
                      {g.info && <PartPreview dxf={g.info} compact />}
                    </div>
                  )}
                  <div className="part__body">
                    <div className="part__head">
                      <span className="mono">Part {String(i + 1).padStart(2, "0")}{p.fileKey ? ` · ${files.find((x) => x.key === p.fileKey)?.name ?? ""}` : ""}</span>
                      {parts.length > 1 && (
                        <button type="button" className="part__x" onClick={() => setParts((ps) => ps.filter((x) => x.uid !== p.uid))}>
                          <Close size={11} /> Remove
                        </button>
                      )}
                    </div>
                    <div className="grid g-part">
                      <label className="field span-2">
                        <span>Part name / number <span className="req">*</span></span>
                        <input id={`f-part-${i}-name`} className="input" value={p.name} onChange={(e) => setPart(p.uid, "name", e.target.value)} placeholder="e.g. BRKT-104 mounting bracket" {...inv(`part.${i}.name`)} />
                        {err(`part.${i}.name`)}
                      </label>
                      <label className="field">
                        <span>Quantity <span className="req">*</span></span>
                        <input id={`f-part-${i}-quantity`} className="input" inputMode="numeric" value={p.quantity} onChange={(e) => setPart(p.uid, "quantity", e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 250" {...inv(`part.${i}.quantity`)} />
                        {err(`part.${i}.quantity`)}
                      </label>
                      <label className="field">
                        <span>Also quote at</span>
                        <input className="input" value={p.breaks} onChange={(e) => setPart(p.uid, "breaks", e.target.value)} placeholder="e.g. 500, 1000" />
                      </label>
                      <label className="field span-2">
                        <span>Material <span className="req">*</span></span>
                        <select id={`f-part-${i}-material`} className="select" value={p.material} onChange={(e) => setPart(p.uid, "material", e.target.value)} {...inv(`part.${i}.material`)}>
                          <option value="">Select material</option>
                          {MATERIALS.map((m) => <option key={m}>{m}</option>)}
                        </select>
                        {err(`part.${i}.material`)}
                        {parts.length > 1 && p.material && <button type="button" className="mini-link" onClick={() => applyAll("material", p.material)}>Use for all parts</button>}
                      </label>
                      <label className="field">
                        <span>Thickness <span className="req">*</span></span>
                        <select id={`f-part-${i}-thickness`} className="select" value={p.thickness} onChange={(e) => setPart(p.uid, "thickness", e.target.value)} {...inv(`part.${i}.thickness`)}>
                          <option value="">Select</option>
                          {THICKNESSES.map((m) => <option key={m}>{m}</option>)}
                        </select>
                        {err(`part.${i}.thickness`)}
                        {parts.length > 1 && p.thickness && <button type="button" className="mini-link" onClick={() => applyAll("thickness", p.thickness)}>Use for all</button>}
                      </label>
                      <label className="field">
                        <span>Edge finish</span>
                        <select className="select" value={p.finish} onChange={(e) => setPart(p.uid, "finish", e.target.value)}>
                          {FINISHES.map((m) => <option key={m}>{m}</option>)}
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setParts((ps) => [...ps, emptyPart({ material: ps[ps.length - 1]?.material, thickness: ps[ps.length - 1]?.thickness })])} disabled={parts.length >= 40}>
            <Plus /> Add a part without a file
          </button>
        </fieldset>

        <fieldset className="fs" id="s-notes">
          <label className="field">
            <span>Notes for the job</span>
            <textarea className="textarea" value={f.notes} onChange={set("notes")} placeholder="Anything the shop should know: show faces, grain direction, etching, tolerances that matter, repeat volumes, target price." />
          </label>
        </fieldset>

        <fieldset className="fs" id="s-timing">
          <legend><span>03</span> Timing &amp; delivery</legend>
          <div className="grid g-2">
            <div className="field">
              <label htmlFor="f-requiredBy" className="field-label">Needed on your dock by <span className="req">*</span></label>
              <input id="f-requiredBy" type="date" min={today} className="input" value={f.requiredBy} onChange={set("requiredBy")} disabled={f.dateFlexible} {...inv("requiredBy")} />
              <label className="check check--inline">
                <input type="checkbox" checked={f.dateFlexible} onChange={set("dateFlexible")} />
                <span>Flexible: quote me your best lead time</span>
              </label>
              {err("requiredBy")}
            </div>
            <div className="field">
              <span className="field-label">Delivery</span>
              <div className="seg" role="radiogroup">
                {[["delivery", "Deliver to us"], ["pickup", "We'll pick up"]].map(([v, l]) => (
                  <label key={v} className="seg__opt">
                    <input type="radio" name="deliveryMethod" value={v} checked={f.deliveryMethod === v} onChange={set("deliveryMethod")} />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
              {f.deliveryMethod === "delivery" && (
                <>
                  <input id="f-deliveryAddress" className="input" style={{ marginTop: 8 }} autoComplete="street-address" value={f.deliveryAddress} onChange={set("deliveryAddress")} placeholder="Street, city, postal code" {...inv("deliveryAddress")} />
                  {err("deliveryAddress")}
                </>
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="fs" id="s-extras">
          <legend><span>04</span> Paperwork &amp; NDA</legend>
          <div className="chips">
            {certificationOptions.map((c) => (
              <label key={c} className="chip">
                <input type="checkbox" checked={certs.includes(c)} onChange={() => setCerts((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))} />
                <span>{c}</span>
              </label>
            ))}
          </div>
          <label className="field" style={{ marginTop: 16 }}>
            <span>Other requirements</span>
            <input className="input" value={f.certNotes} onChange={set("certNotes")} placeholder="e.g. heat numbers on parts, specific mill, inspection report" />
          </label>
          <label className="check" style={{ marginTop: 20 }}>
            <input type="checkbox" checked={f.nda} onChange={set("nda")} />
            <span>I need an NDA in place first<small>We&rsquo;ll sign yours or send our mutual NDA before we share anything with a shop.</small></span>
          </label>
        </fieldset>

        <fieldset className="fs" id="s-contact">
          <legend><span>05</span> Contact</legend>
          <div className="grid g-2">
            <label className="field">
              <span>Name <span className="req">*</span></span>
              <input id="f-name" className="input" autoComplete="name" value={f.name} onChange={set("name")} {...inv("name")} />
              {err("name")}
            </label>
            <label className="field">
              <span>Company <span className="req">*</span></span>
              <input id="f-company" className="input" autoComplete="organization" value={f.company} onChange={set("company")} {...inv("company")} />
              {err("company")}
            </label>
            <label className="field">
              <span>Email <span className="req">*</span></span>
              <input id="f-email" type="email" className="input" autoComplete="email" value={f.email} onChange={set("email")} {...inv("email")} />
              {err("email")}
            </label>
            <label className="field">
              <span>Phone</span>
              <input type="tel" className="input" autoComplete="tel" value={f.phone} onChange={set("phone")} />
            </label>
            <label className="field">
              <span>Role</span>
              <input className="input" autoComplete="organization-title" value={f.role} onChange={set("role")} placeholder="e.g. Buyer, Design engineer" />
            </label>
            <label className="field">
              <span>How did you hear about us?</span>
              <input className="input" value={f.referral} onChange={set("referral")} />
            </label>
          </div>
        </fieldset>

        <div className="rfq__submit">
          {formError && <p className="form-err" role="alert">{formError}</p>}
          <button type="submit" className="btn btn--accent btn--lg" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : uploading ? "Waiting for uploads…" : "Send for quote"} <Arrow />
          </button>
          <p className="hint">
            By sending you agree to our <Link href="/privacy">privacy &amp; confidentiality terms</Link>. Shops never see your contact details.
          </p>
        </div>
      </form>
    </div>
  );
}
