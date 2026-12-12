"use client";
import { useEffect, useState } from "react";
import { capabilities } from "@/lib/capabilities";
import { capacityOptions, materialOptions, shopCertOptions, sizeOptions, volumeOptions } from "@/lib/schemas";
import { site } from "@/lib/site";
import { FileDrop, type FileItem } from "./FileDrop";
import { Arrow, Check } from "./Icons";

type Errors = Record<string, string | undefined>;

export function ShopForm({ mode }: { mode: "blob" | "local" }) {
  const [draftId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => setStartedAt(Date.now()), []);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [f, setF] = useState({
    company: "", contactName: "", email: "", phone: "", website: "", city: "", employees: "",
    equipment: "", envelope: "", certNotes: "", capacity: "", leadTime: "", notes: "", hp: "", agree: false,
  });
  const [lists, setLists] = useState<Record<"processes" | "materials" | "certifications" | "volumes", string[]>>({
    processes: [], materials: [], certifications: [], volumes: [],
  });
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [formError, setFormError] = useState("");

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((v) => ({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const toggle = (k: keyof typeof lists, v: string) =>
    setLists((l) => ({ ...l, [k]: l[k].includes(v) ? l[k].filter((x) => x !== v) : [...l[k], v] }));

  const uploading = files.some((x) => x.status === "uploading");

  function validate(): Errors {
    const e: Errors = {};
    if (!f.company.trim()) e.company = "Shop name";
    if (f.contactName.trim().length < 2) e.contactName = "Your name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Valid email please";
    if (f.phone.replace(/\D/g, "").length < 7) e.phone = "Phone number";
    if (f.city.trim().length < 2) e.city = "City or town";
    if (!lists.processes.length) e.processes = "Pick at least one";
    if (f.equipment.trim().length < 10) e.equipment = "List your main equipment";
    if (!f.agree) e.agree = "Please confirm to continue";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError("A few fields need attention.");
      document.getElementById(`s-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    if (uploading) return setFormError("Hang on, files are still uploading.");
    setState("sending");
    try {
      const res = await fetch("/api/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          ...lists,
          draftId,
          startedAt,
          files: files.filter((x) => x.status === "done").map((x) => ({ name: x.name, pathname: x.pathname, size: x.size })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fe: Errors = {};
        for (const [k, v] of Object.entries(body.fields ?? {})) fe[k] = (v as string[])[0];
        setErrors(fe);
        throw new Error(body.error || "Something went wrong.");
      }
      setState("done");
      document.getElementById("apply")?.scrollIntoView({ behavior: "smooth" });
    } catch (err) {
      setFormError(`${(err as Error).message} If it keeps happening, email ${site.email}.`);
      setState("idle");
    }
  }

  if (state === "done")
    return (
      <div className="rfq-done reg-marks">
        <p className="label"><span className="ok-dot"><Check size={12} /></span> Application received</p>
        <h2 className="h2" style={{ marginTop: 20 }}>Thanks. We&rsquo;ll be in touch.</h2>
        <p className="lead">
          We review every shop personally. Expect a call or email to talk through your equipment and the kind of work
          you want more of.
        </p>
      </div>
    );

  const err = (k: string) => (errors[k] ? <span className="field-err">{errors[k]}</span> : null);
  const inv = (k: string) => (errors[k] ? { "aria-invalid": true as const } : {});

  return (
    <form className="rfq__form" onSubmit={submit} noValidate>
      <input className="hp" tabIndex={-1} autoComplete="off" name="shop_hp" value={f.hp} onChange={set("hp")} aria-hidden="true" />

      <fieldset className="fs">
        <legend><span>01</span> Your shop</legend>
        <div className="grid g-2">
          <label className="field"><span>Shop name <span className="req">*</span></span>
            <input id="s-company" className="input" autoComplete="organization" value={f.company} onChange={set("company")} {...inv("company")} />{err("company")}</label>
          <label className="field"><span>City / town <span className="req">*</span></span>
            <input id="s-city" className="input" value={f.city} onChange={set("city")} placeholder="e.g. Elmira" {...inv("city")} />{err("city")}</label>
          <label className="field"><span>Contact name <span className="req">*</span></span>
            <input id="s-contactName" className="input" autoComplete="name" value={f.contactName} onChange={set("contactName")} {...inv("contactName")} />{err("contactName")}</label>
          <label className="field"><span>Phone <span className="req">*</span></span>
            <input id="s-phone" type="tel" className="input" autoComplete="tel" value={f.phone} onChange={set("phone")} {...inv("phone")} />{err("phone")}</label>
          <label className="field"><span>Email <span className="req">*</span></span>
            <input id="s-email" type="email" className="input" autoComplete="email" value={f.email} onChange={set("email")} {...inv("email")} />{err("email")}</label>
          <label className="field"><span>Website</span>
            <input className="input" value={f.website} onChange={set("website")} placeholder="example.ca" /></label>
          <label className="field"><span>People on the floor</span>
            <select className="select" value={f.employees} onChange={set("employees")}>
              <option value="">Select</option>
              {sizeOptions.map((o) => <option key={o}>{o}</option>)}
            </select></label>
        </div>
      </fieldset>

      <fieldset className="fs">
        <legend><span>02</span> Capabilities</legend>
        <div className="field">
          <span>Processes you do in-house <span className="req">*</span></span>
          <div className="chips" id="s-processes" tabIndex={-1}>
            {capabilities.map((c) => (
              <label key={c.slug} className="chip">
                <input type="checkbox" checked={lists.processes.includes(c.slug)} onChange={() => toggle("processes", c.slug)} />
                <span>{c.title}</span>
              </label>
            ))}
          </div>
          {err("processes")}
        </div>
        <label className="field" style={{ marginTop: 24 }}>
          <span>Key equipment <span className="req">*</span></span>
          <textarea id="s-equipment" className="textarea" value={f.equipment} onChange={set("equipment")} {...inv("equipment")}
            placeholder={"e.g.\n6 kW fibre laser, 5x10 bed\n2 press brakes, 175T x 12ft\nHaas VF-4, ST-20\nMIG / TIG, 4 welding stations"} />
          {err("equipment")}
        </label>
        <div className="field" style={{ marginTop: 24 }}>
          <span>Materials</span>
          <div className="chips">
            {materialOptions.map((m) => (
              <label key={m} className="chip"><input type="checkbox" checked={lists.materials.includes(m)} onChange={() => toggle("materials", m)} /><span>{m}</span></label>
            ))}
          </div>
        </div>
        <label className="field" style={{ marginTop: 24 }}>
          <span>Size limits</span>
          <input className="input" value={f.envelope} onChange={set("envelope")} placeholder="e.g. max sheet 5x10 ft, max plate 1in, max weldment 3 t" />
        </label>
      </fieldset>

      <fieldset className="fs">
        <legend><span>03</span> Certifications</legend>
        <div className="grid g-2">
          {shopCertOptions.map((c) => (
            <label key={c} className="check"><input type="checkbox" checked={lists.certifications.includes(c)} onChange={() => toggle("certifications", c)} /><span>{c}</span></label>
          ))}
        </div>
        <label className="field" style={{ marginTop: 16 }}>
          <span>Details</span>
          <input className="input" value={f.certNotes} onChange={set("certNotes")} placeholder="Certificate numbers, registrar, expiry, other approvals" />
        </label>
      </fieldset>

      <fieldset className="fs">
        <legend><span>04</span> Capacity</legend>
        <div className="field">
          <span>Order sizes you want more of</span>
          <div className="chips">
            {volumeOptions.map((v) => (
              <label key={v} className="chip"><input type="checkbox" checked={lists.volumes.includes(v)} onChange={() => toggle("volumes", v)} /><span>{v}</span></label>
            ))}
          </div>
        </div>
        <div className="grid g-2" style={{ marginTop: 24 }}>
          <label className="field"><span>Open capacity right now</span>
            <select className="select" value={f.capacity} onChange={set("capacity")}>
              <option value="">Select</option>
              {capacityOptions.map((o) => <option key={o}>{o}</option>)}
            </select></label>
          <label className="field"><span>Typical lead time</span>
            <input className="input" value={f.leadTime} onChange={set("leadTime")} placeholder="e.g. 2–3 weeks for fabricated parts" /></label>
        </div>
        <label className="field" style={{ marginTop: 24 }}>
          <span>Anything else we should know?</span>
          <textarea className="textarea" value={f.notes} onChange={set("notes")} placeholder="Work you love, work you won't take, customers or industries you already serve." />
        </label>
        <div className="field" style={{ marginTop: 24 }}>
          <span>Equipment list, line card or shop photos <span className="muted">(optional)</span></span>
          <FileDrop kind="shops" draftId={draftId} mode={mode} items={files} setItems={setFiles} title="Drop files here" hint="PDF · JPG · PNG · ZIP" />
        </div>
      </fieldset>

      <div className="rfq__submit">
        <label className="check" style={{ width: "100%" }}>
          <input id="s-agree" type="checkbox" checked={f.agree} onChange={set("agree")} {...inv("agree")} />
          <span>
            I understand that on Pressure Point jobs, Pressure Point is the customer and the point of contact with the end client, and our shop
            won&rsquo;t contact those clients directly about Pressure Point work.
          </span>
        </label>
        {err("agree")}
        {formError && <p className="form-err" role="alert">{formError}</p>}
        <button type="submit" className="btn btn--accent btn--lg" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Apply as a shop partner"} <Arrow />
        </button>
      </div>
    </form>
  );
}
