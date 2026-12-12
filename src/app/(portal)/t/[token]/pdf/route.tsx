import { trackingByToken } from "@/lib/portal";
import { ProgressPdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const d = await trackingByToken((await params).token);
  if (!d) return new Response("Not found", { status: 404 });
  return pdfResponse(<ProgressPdf job={d.job} customer={d.customer} parts={d.parts} files={d.files} quote={d.quote} events={d.events} drew={d.drew} approved={d.drawing?.status === "approved"} />, `${d.job.ref}-progress-${new Date().toISOString().slice(0, 10)}.pdf`);
}
