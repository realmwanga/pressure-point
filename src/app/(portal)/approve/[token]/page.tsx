import Link from "next/link";
import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { currentUser } from "@/lib/auth";
import { designByApprovalToken, designLinks } from "@/lib/designs";
import { site } from "@/lib/site";
import { approveDrawingAction, drawingChangesAction } from "../../actions";

export const metadata = { title: "Check your drawing" };

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "long", day: "numeric" }) : "");

/** The customer checks the drawing our designer made, then approves it or asks for changes. No login. */
export default async function Approve({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await params;
  const { e } = await searchParams;
  const found = await designByApprovalToken(token, !(await currentUser()));
  if (!found) notFound();
  const { design: d, full, newerToken } = found;
  const { job, customer, parts } = full;
  const files = await designLinks(d.files, `${job.ref}-drawing`);
  const open = d.status === "customer";

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <p className="olabel">{customer.company} · {job.ref}{d.n > 1 ? ` · Version ${d.n}` : ""}</p>
          <h1 className="ptitle">{open ? "Please check your drawing." : d.status === "approved" ? "Drawing approved." : "Drawing"}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a className="btn btn--ghost btn--sm" href={`/approve/${token}/pdf`}>Download PDF</a>
          <Link href={`/t/${job.token}`} className="btn btn--ghost btn--sm">Order status</Link>
        </div>
      </div>

      {e && <div className="banner banner--warn" role="alert"><b>{e}</b></div>}
      {d.status === "approved" && <div className="banner banner--ok"><b>Approved {fmt(d.decidedAt)} by {d.approvedName}.</b><span>We&rsquo;re getting it priced now. You&rsquo;ll have one firm quote by email in {site.quoteTurnaround}.</span></div>}
      {d.status === "changes" && <div className="banner banner--muted"><b>You asked for changes.</b><span>{newerToken ? <Link href={`/approve/${newerToken}`}>Open the new version →</Link> : "Our designer is on it. You'll get the new version by email."}</span></div>}
      {(d.status === "cancelled") && <div className="banner banner--muted"><b>This drawing is no longer needed.</b><span>Questions? Email {site.email}.</span></div>}

      {open && <p className="plead">We drew this from what you told us. Check the overall size, the holes and the shape. Nothing is cut until you approve it.</p>}
      {d.teamNote && <p className="qdoc__note">{d.teamNote}</p>}

      <section className="psec">
        <h2>The drawing</h2>
        {files.filter((f) => f.dxf).map((f, i) => <PartPreview key={f.pathname} dxf={f.dxf!} label={parts[i] ? `${parts[i].idx}. ${parts[i].name}` : f.name} />)}
        <ul className="flist">{files.map((f, i) => <li key={f.pathname}><a href={f.url}>{`${job.ref}-drawing-${i + 1}.${f.ext}`}</a><span className="muted">{f.ext === "pdf" ? "Drawing with dimensions" : f.ext === "dxf" ? "Cutting file" : ""}</span></li>)}</ul>
      </section>

      <section className="psec">
        <h2>Parts</h2>
        <dl className="pfacts">
          {parts.map((p) => <div key={p.id}><dt>{p.idx}. {p.quantity.toLocaleString()} pcs</dt><dd>{[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</dd></div>)}
        </dl>
      </section>

      {open && (
        <div className="accept" id="approve">
          <form action={approveDrawingAction.bind(null, token)} className="accept__box">
            <h2>Approve the drawing</h2>
            <p>We&rsquo;ll get it priced right away and send you one firm quote in {site.quoteTurnaround}. Approving doesn&rsquo;t place an order.</p>
            <label className="field"><span>Your name</span><input name="name" className="input" required autoComplete="name" defaultValue={customer.name} /></label>
            <label className="check"><input type="checkbox" name="agree" required /><span>I&rsquo;ve checked the size, holes and shape, and this is the part I need.</span></label>
            <button className="btn btn--accent">Approve drawing</button>
          </form>
          <form action={drawingChangesAction.bind(null, token)} className="accept__box accept__box--alt">
            <h2>Something&rsquo;s not right?</h2>
            <p>Tell us what to change. Our designer will send you a new version.</p>
            <label className="field"><span>What should change</span><textarea name="comment" className="textarea" rows={4} required placeholder="e.g. The holes should be 3/8 inch, and the plate 2 inches wider." /></label>
            <button className="btn btn--ghost">Ask for changes</button>
          </form>
        </div>
      )}
    </>
  );
}
