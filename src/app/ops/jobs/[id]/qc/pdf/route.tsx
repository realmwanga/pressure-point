import { requireOps } from "@/lib/auth";
import { getJob } from "@/lib/jobs";
import { getQc, qcLog } from "@/lib/qc";
import { pdfResponse, renderPdf } from "@/pdf/kit";
import { appendAttachments, loadAttachments } from "@/pdf/packet";
import { QcReportPdf, stageLabel } from "@/pdf/qc";

/** PP-QC inspection report. ?photos=1 adds the current round's photos, ?history=1 corrections/holds/earlier rounds, ?internal=1 the internal copy. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireOps();
  const { id } = await params;
  const url = new URL(request.url);
  const opts = { photos: url.searchParams.get("photos") === "1", history: url.searchParams.get("history") === "1", internal: url.searchParams.get("internal") === "1" };
  const [full, q] = await Promise.all([getJob(id), getQc(id)]);
  if (!full || !q) return new Response("Not found", { status: 404 });
  const awarded = full.requests.find((x) => x.r.status === "awarded");
  const photos = opts.photos ? q.photos.filter((p) => opts.history || p.round === q.qc.round) : [];
  const { ok } = await loadAttachments(photos.map((p, i) => ({ label: `Photo ${i + 1}: ${stageLabel(p.stage)}${q.qc.round > 1 ? `, round ${p.round}` : ""}`, pathname: p.pathname, ext: p.name.split(".").pop()!.toLowerCase() })));
  const main = await renderPdf(<QcReportPdf job={full.job} customer={full.customer} parts={full.parts} q={q} opts={opts} shopName={awarded?.shop.name ?? null} photoNames={ok.map((x) => x.a.label)} />);
  await qcLog(id, `ops:${u}`, "report", `Inspection report PDF made (${[opts.internal ? "internal" : "customer", opts.photos && "photos", opts.history && "with history"].filter(Boolean).join(", ")}).`, q.qc.round);
  return pdfResponse(await appendAttachments(main, ok), `${full.job.ref}-inspection${opts.internal ? "-internal" : ""}.pdf`);
}
