"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { capabilities } from "@/lib/capabilities";
import { certificationOptions } from "@/lib/schemas";
import { site } from "@/lib/site";
import { FileDrop, type FileItem } from "./FileDrop";
import { Arrow, Plus, Close, Check } from "./Icons";

type Part = { name: string; quantity: string; breaks: string; material: string; finish: string };
const emptyPart = (): Part => ({ name: "", quantity: "", breaks: "", material: "", finish: "" });
type Errors = Record<string, string | undefined>;

const steps = [
  ["files", "Files"],
  ["parts", "Parts & quantities"],
  ["reqs", "Requirements"],
  ["timing", "Timing & delivery"],
  ["conf", "Confidentiality"],
  ["contact", "Contact"],
] as const;

export function RfqForm({ mode, initialProcess }: { mode: "blob" | "local"; initialProcess?: string }) {
  const [draftId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => setStartedAt(Date.now()), []);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [parts, setParts] = useState<Part[]>([emptyPart()]);
  const [processes, setProcesses] = useState<string[]>(initialProcess ? [initialProcess] : []);
  const [f, setF] = useState({
    description: "",
    tolerance: "per-drawing",
    toleranceNotes: "",
    certNotes: "",
    requiredBy: "",
    dateFlexible: false,
    delivery: "",
    nda: "standard",
    name: "",
    company: "",
    email: "",
    phone: "",
    role: "",
    referral: "",
    hp: "",
  });
  const [certs, setCerts] = useState<string[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [formError, setFormError] = useState("");
  const [ref, setRef] = useState("");

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((v) => ({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const toggle = (list: string[], setList: (v: string[]) => void, v: string) =>
    setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const setPart = (i: number, k: keyof Part, v: string) =>
    setParts((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const uploading = files.some((x) => x.status === "uploading");
  const ready = files.filter((x) => x.status === "done");
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  function validate(): Errors {
    const e: Errors = {};
    parts.forEach((p, i) => {
      if (!p.name.trim()) e[`part.${i}.name`] = "Name or part number";
      if (!/^\d+$/.test(p.quantity) || +p.quantity < 1) e[`part.${i}.quantity`] = "Whole number";
    });
    if (!f.requiredBy && !f.dateFlexible) e.requiredBy = "Pick a date or tick flexible";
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
      const first = Object.keys(e)[0].replace(/\./g, "-");
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (uploading) return setFormError("Hang on, files are still uploading.");
    if (files.some((x) => x.status === "error")) return setFormError("Remove the files that failed to upload, or try adding them again.");

    setState("sending");
    try {
      const res = await fetch("/api/rfq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          draftId,
          startedAt,
          processes,
          certifications: certs,
          parts: parts.map((p) => ({ ...p, quantity: Number(p.quantity) })),
          files: ready.map((x) => ({ name: x.name, pathname: x.pathname, size: x.size })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fe: Errors = {};
        for (const [k, v] of Object.entries(body.fields ?? {})) fe[k] = (v as string[])[0];
        setErrors(fe);
        throw new Error(body.error || "Something went wrong.");
      }
      setRef(body.ref);
      setState("done");
      requestAnimationFrame(() => document.querySelector(".rfq-done")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch (err) {
      setFormError(`${(err as Error).message} If it keeps happening, email ${site.email}.`);
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <div className="rfq-done reg-marks">
        <p className="label"><span className="ok-dot"><Check size={12} /></span> RFQ received</p>
        <p className="rfq-done__ref">{ref}</p>
        <h2 className="h2">Thanks{f.name ? `, ${f.name.split(" ")[0]}` : ""}. It&rsquo;s with us.</h2>
        <p className="lead">
          A confirmation is on its way to <strong>{f.email}</strong>. We&rsquo;ll review the package, match it with the right shop
          and come back with a quote, usually within {site.quoteTurnaround}.
          {f.nda === "required" && " We'll send the NDA first, as you asked."}
        </p>
        <ol className="rfq-next">
          <li><span>20</span> We review your files and match the work</li>
          <li><span>30</span> You get one quote covering every process</li>
          <li><span>40</span> Reply to the confirmation email to add files or make changes</li>
        </ol>
        <div className="btn-row" style={{ marginTop: 32 }}>
          <Link href="/" className="btn btn--ghost">Back to home</Link>
          <button className="btn" onClick={() => location.reload()}>Submit another RFQ</button>
        </div>
      </div>
    );
  }

  const err = (k: string) =>
    errors[k] ? <span className="field-err" id={`e-${k.replace(/\./g, "-")}`}>{errors[k]}</span> : null;
  const inv = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `e-${k.replace(/\./g, "-")}` } : {});

  return (
    <div className="rfq">
      <aside className="rfq__side">
        <div className="tblock">
          <div className="tblock__row tblock__row--head">
            <span>Request for quote</span>
            <span className="accent">JP FEHR</span>
          </div>
          <div className="tblock__grid">
            <div><span>Date</span><b>{today}</b></div>
            <div><span>Line items</span><b>{parts.length}</b></div>
            <div><span>Files</span><b>{ready.length}{uploading ? " +" : ""}</b></div>
            <div><span>NDA</span><b>{f.nda === "required" ? "Required" : "Standard"}</b></div>
          </div>
          <nav className="tblock__nav" aria-label="Form sections">
            {steps.map(([id, label], i) => (
              <a key={id} href={`#s-${id}`}><span>0{i + 1}</span>{label}</a>
            ))}
          </nav>
        </div>
        <p className="hint" style={{ marginTop: 16 }}>
          Prefer email? Send drawings to <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </aside>

      <form className="rfq__form" onSubmit={submit} noValidate>
        <input className="hp" tabIndex={-1} autoComplete="off" name="company_url" value={f.hp} onChange={set("hp")} aria-hidden="true" />

        <fieldset className="fs" id="s-files">
          <legend><span>01</span> Files</legend>
          <p className="fs__intro">A 3D model plus a PDF drawing gets the most accurate quote. DXF alone is fine for flat laser-cut parts.</p>
          {f.nda === "required" && <p className="note" style={{ marginBottom: 16 }}>NDA selected: files are optional. We&rsquo;ll send the NDA before asking for drawings.</p>}
          <FileDrop kind="rfq" draftId={draftId} mode={mode} items={files} setItems={setFiles} />
        </fieldset>

        <fieldset className="fs" id="s-parts">
          <legend><span>02</span> Parts &amp; quantities</legend>
          <p className="fs__intro">One line per part. Add quantity breaks if you want pricing at more than one volume.</p>
          <div className="parts">
            {parts.map((p, i) => (
              <div className="part" key={i}>
                <div className="part__head">
                  <span className="mono">Item {String(i + 1).padStart(2, "0")}</span>
                  {parts.length > 1 && (
                    <button type="button" className="part__x" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))}>
                      <Close size={11} /> Remove
                    </button>
                  )}
                </div>
                <div className="grid g-part">
                  <label className="field span-2">
                    <span>Part name / number <span className="req">*</span></span>
                    <input id={`f-part-${i}-name`} className="input" value={p.name} onChange={(e) => setPart(i, "name", e.target.value)} placeholder="e.g. BRKT-104 mounting bracket" {...inv(`part.${i}.name`)} />
                    {err(`part.${i}.name`)}
                  </label>
                  <label className="field">
                    <span>Quantity <span className="req">*</span></span>
                    <input id={`f-part-${i}-quantity`} className="input" inputMode="numeric" value={p.quantity} onChange={(e) => setPart(i, "quantity", e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 250" {...inv(`part.${i}.quantity`)} />
                    {err(`part.${i}.quantity`)}
                  </label>
                  <label className="field">
                    <span>Also quote at</span>
                    <input className="input" value={p.breaks} onChange={(e) => setPart(i, "breaks", e.target.value)} placeholder="e.g. 500, 1000" />
                  </label>
                  <label className="field span-2">
                    <span>Material &amp; thickness</span>
                    <input className="input" value={p.material} onChange={(e) => setPart(i, "material", e.target.value)} placeholder="e.g. 1/4in A36, 304 SS 16ga, 6061-T6" />
                  </label>
                  <label className="field span-2">
                    <span>Finish</span>
                    <input className="input" value={p.finish} onChange={(e) => setPart(i, "finish", e.target.value)} placeholder="e.g. Powder coat RAL 9005, zinc plate, as-machined" />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setParts((ps) => [...ps, emptyPart()])} disabled={parts.length >= 25}>
            <Plus /> Add another part
          </button>

          <div className="field" style={{ marginTop: 32 }}>
            <span>Processes involved <span className="muted">(best guess is fine)</span></span>
            <div className="chips">
              {capabilities.map((c) => (
                <label key={c.slug} className="chip">
                  <input type="checkbox" checked={processes.includes(c.slug)} onChange={() => toggle(processes, setProcesses, c.slug)} />
                  <span>{c.title}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="field" style={{ marginTop: 24 }}>
            <span>Project notes</span>
            <textarea className="textarea" value={f.description} onChange={set("description")} placeholder="What is the part for? Anything the shop should know: critical features, assembly, packaging, repeat volumes, target price." />
          </label>
        </fieldset>

        <fieldset className="fs" id="s-reqs">
          <legend><span>03</span> Requirements</legend>
          <div className="field">
            <span>Tolerances</span>
            <div className="grid g-3">
              {[
                ["standard", "Standard", "General shop tolerances are fine"],
                ["per-drawing", "As drawn", "Tolerances are on the drawing"],
                ["tight", "Tight / critical", "Some features need close control"],
              ].map(([v, t, s]) => (
                <label className="check" key={v}>
                  <input type="radio" name="tolerance" value={v} checked={f.tolerance === v} onChange={set("tolerance")} />
                  <span>{t}<small>{s}</small></span>
                </label>
              ))}
            </div>
          </div>
          {f.tolerance === "tight" && (
            <label className="field" style={{ marginTop: 16 }}>
              <span>Which features, and what tolerance?</span>
              <input className="input" value={f.toleranceNotes} onChange={set("toleranceNotes")} placeholder="e.g. Bore Ø25 H7, flatness 0.05 on mounting face" />
            </label>
          )}

          <div className="field" style={{ marginTop: 28 }}>
            <span>Certifications &amp; documentation</span>
            <div className="grid g-2">
              {certificationOptions.map((c) => (
                <label className="check" key={c}>
                  <input type="checkbox" checked={certs.includes(c)} onChange={() => toggle(certs, setCerts, c)} />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          </div>
          <label className="field" style={{ marginTop: 16 }}>
            <span>Other requirements</span>
            <input className="input" value={f.certNotes} onChange={set("certNotes")} placeholder="e.g. CWB W59 weld inspection, Canadian-made material, ITAR" />
          </label>
        </fieldset>

        <fieldset className="fs" id="s-timing">
          <legend><span>04</span> Timing &amp; delivery</legend>
          <div className="grid g-2">
            <div className="field">
              <label htmlFor="f-requiredBy" className="field-label">Required by <span className="req">*</span></label>
              <input id="f-requiredBy" type="date" min={today} className="input" value={f.requiredBy} onChange={set("requiredBy")} disabled={f.dateFlexible} {...inv("requiredBy")} />
              <label className="check check--inline">
                <input type="checkbox" checked={f.dateFlexible} onChange={set("dateFlexible")} />
                <span>Flexible: quote me your best lead time</span>
              </label>
              {err("requiredBy")}
            </div>
            <label className="field">
              <span>Deliver to</span>
              <input className="input" value={f.delivery} onChange={set("delivery")} placeholder="City and postal code, or 'pickup'" />
            </label>
          </div>
        </fieldset>

        <fieldset className="fs" id="s-conf">
          <legend><span>05</span> Confidentiality</legend>
          <div className="grid g-2">
            <label className="check">
              <input type="radio" name="nda" value="standard" checked={f.nda === "standard"} onChange={set("nda")} />
              <span>Standard confidentiality<small>Files are stored privately and shared only with shops quoting this job.</small></span>
            </label>
            <label className="check">
              <input type="radio" name="nda" value="required" checked={f.nda === "required"} onChange={set("nda")} />
              <span>NDA required first<small>We&rsquo;ll sign yours or send our mutual NDA before reviewing details.</small></span>
            </label>
          </div>
        </fieldset>

        <fieldset className="fs" id="s-contact">
          <legend><span>06</span> Contact</legend>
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
            {state === "sending" ? "Sending…" : uploading ? "Waiting for uploads…" : "Submit RFQ"} <Arrow />
          </button>
          <p className="hint">
            By submitting you agree to our <Link href="/privacy">privacy &amp; confidentiality terms</Link>. We never share your
            contact details with shops.
          </p>
        </div>
      </form>
    </div>
  );
}
