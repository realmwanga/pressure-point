import { shopJobByToken } from "@/lib/portal";
import { ShopSheetPdf } from "@/pdf/docs";
import { pdfResponse, renderPdf } from "@/pdf/kit";
import { appendAttachments, loadAttachments } from "@/pdf/packet";

/** The shop's job packet: order + every part + the job's PDF drawings and photos, in one printable PDF. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await shopJobByToken((await params).token, false);
  if (!d) return new Response("Not found", { status: 404 });
  // Blind names, the same ones the shop sees on its job page.
  const nameOf = new Map(d.links.map((l) => [l.id, l.name]));
  const { ok, skipped } = await loadAttachments(
    d.files.filter((f) => f.ext !== "dxf").map((f) => ({ label: nameOf.get(f.id) ?? f.ext, pathname: f.pathname, ext: f.ext })),
  );
  const main = await renderPdf(<ShopSheetPdf req={d.req} shop={d.shop} job={d.job} parts={d.parts} files={d.files} attached={ok.map((x) => x.a.label)} skipped={skipped} />);
  const merged = await appendAttachments(main, ok);
  return pdfResponse(merged, `${d.job.ref}-${d.req.status === "awarded" ? "PO" : "job"}-packet.pdf`);
}
