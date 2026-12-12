import { requireOps } from "@/lib/auth";
import { listJobs } from "@/lib/jobs";
import { PipelinePdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET() {
  await requireOps();
  const rows = await listJobs();
  return pdfResponse(<PipelinePdf rows={rows} />, `pipeline-${new Date().toISOString().slice(0, 10)}.pdf`);
}
