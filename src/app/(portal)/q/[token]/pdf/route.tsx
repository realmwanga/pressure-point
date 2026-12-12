import { quoteByToken } from "@/lib/portal";
import { QuotePdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await quoteByToken((await params).token);
  if (!d || d.quote.status === "draft") return new Response("Not found", { status: 404 });
  return pdfResponse(<QuotePdf q={d.quote} job={d.job} customer={d.customer} parts={d.parts} />, `${d.quote.number}.pdf`);
}
