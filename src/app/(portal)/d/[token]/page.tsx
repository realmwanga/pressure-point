import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { designByDesignerToken, designLinks } from "@/lib/designs";
import { fileLinks } from "@/lib/jobs";
import { uploadMode } from "@/lib/files";
import { DesignUpload } from "./DesignUpload";

export const metadata = { title: "Drawing brief" };

/** The in-house designer's page for one round: the brief, the customer's photos, and the upload. No login. */
export default async function DesignerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await designByDesignerToken(token);
  if (!found) notFound();
  const { design: d, full } = found;
  const { job, parts, files } = full;
  const [refs, sent] = await Promise.all([fileLinks(files), designLinks(d.files)]);
  const open = d.status === "drawing";

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <p className="olabel">{job.ref} · Drawing round {d.n}</p>
          <h1 className="ptitle">{open ? "Drawing needed." : d.status === "review" ? "Sent. Thanks." : "This round is closed."}</h1>
        </div>
        <a className="btn btn--ghost btn--sm" href={`/d/${token}/pdf`}>Download brief (PDF)</a>
      </div>
      <p className="plead">
        {open ? `Draw the part from the brief below${job.requiredBy ? `. The customer needs parts by ${job.requiredBy}, so sooner is better` : ""}.`
          : d.status === "review" ? "The team is checking it, then it goes to the customer to approve. If anything needs changing you'll get a new link."
          : d.status === "approved" ? "The customer approved this drawing." : "A newer round replaced this one. Check your email for the latest link."}
      </p>

      <section className="psec">
        <h2>Brief</h2>
        <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{d.brief}</p>
      </section>

      <section className="psec">
        <h2>Parts · {parts.length}</h2>
        <dl className="pfacts">
          {parts.map((p) => <div key={p.id}><dt>{p.idx}. {p.quantity} pcs</dt><dd>{[p.material, p.thickness, p.finish].filter(Boolean).join(" · ")}</dd></div>)}
        </dl>
      </section>

      {refs.length > 0 && (
        <section className="psec">
          <h2>Customer photos and sketches</h2>
          <ul className="flist">{refs.map((l) => <li key={l.url}><a href={l.url}>{l.name}</a><span className="muted">{l.size}</span></li>)}</ul>
        </section>
      )}

      {open ? (
        <DesignUpload token={token} draftId={`${d.id}-design`} mode={uploadMode()} />
      ) : sent.length > 0 && (
        <section className="psec">
          <h2>What you sent</h2>
          {sent.filter((f) => f.dxf).map((f) => <PartPreview key={f.pathname} dxf={f.dxf!} label={f.name} />)}
          <ul className="flist">{sent.map((f) => <li key={f.pathname}><a href={f.url}>{f.name}</a></li>)}</ul>
          {d.designerNote && <p className="muted">“{d.designerNote}”</p>}
        </section>
      )}
    </>
  );
}
