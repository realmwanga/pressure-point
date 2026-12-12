import { shopJobByToken } from "@/lib/portal";
import { ShopSheetPdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await shopJobByToken((await params).token, false);
  if (!d) return new Response("Not found", { status: 404 });
  return pdfResponse(<ShopSheetPdf req={d.req} shop={d.shop} job={d.job} parts={d.parts} files={d.files} />, `${d.job.ref}-${d.req.status === "awarded" ? "PO" : "RFQ"}.pdf`);
}
