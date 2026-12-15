import { shopJobByToken } from "@/lib/portal";
import { ShopSheetPdf } from "@/pdf/docs";
import { pdfResponse, renderPdf } from "@/pdf/kit";
import { appendAttachments, loadAttachments } from "@/pdf/packet";
import QRCode from "qrcode";
import { baseUrl } from "@/lib/jobs";
import { getQc } from "@/lib/qc";
import { fmtTol, fmtVal, letter, sampleLabels } from "@/lib/qc-shared";

/** The shop's job packet: order + every part + the job's PDF drawings and photos, in one printable PDF. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await shopJobByToken((await params).token, false);
  if (!d) return new Response("Not found", { status: 404 });
  // Blind names, the same ones the shop sees on its job page.
  const nameOf = new Map(d.links.map((l) => [l.id, l.name]));
  const { ok, skipped } = await loadAttachments(
    d.files.filter((f) => f.ext !== "dxf").map((f) => ({ label: nameOf.get(f.id) ?? f.ext, pathname: f.pathname, ext: f.ext })),
  );
  // PP-QC: the awarded shop's packet carries the floor QR on page 1 and a paper backup of the checks per part.
  const q = d.req.status === "awarded" ? await getQc(d.req.jobId) : null;
  const qc = q ? await (async () => {
    const url = `${await baseUrl()}/f/${q.qc.token}`;
    const u = q.qc.unit;
    const order = new Map<string, number>();
    return {
      url, qr: await QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: "M" }), samples: sampleLabels(q.qc.samples),
      checks: [...q.checks].sort((a, b) => a.idx - b.idx).map((c) => {
        const i = order.get(c.partId) ?? 0; order.set(c.partId, i + 1);
        return { partId: c.partId, letter: letter(i), label: c.label, target: `${fmtVal(c.nominal, u)} ${u} ${fmtTol(c, u)}` };
      }),
    };
  })() : null;
  const main = await renderPdf(<ShopSheetPdf req={d.req} shop={d.shop} job={d.job} parts={d.parts} files={d.files} attached={ok.map((x) => x.a.label)} skipped={skipped} qc={qc} />);
  const merged = await appendAttachments(main, ok);
  return pdfResponse(merged, `${d.job.ref}-${d.req.status === "awarded" ? "PO" : "job"}-packet.pdf`);
}
