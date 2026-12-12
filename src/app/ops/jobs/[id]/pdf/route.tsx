import { requireOps } from "@/lib/auth";
import { roundsAsc } from "@/lib/designs";
import { getJob } from "@/lib/jobs";
import { JobSummaryPdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireOps();
  const { id } = await params;
  const full = await getJob(id);
  if (!full) return new Response("Not found", { status: 404 });
  const rounds = await roundsAsc(id);
  return pdfResponse(<JobSummaryPdf {...full} rounds={rounds} />, `${full.job.ref}-summary-${new Date().toISOString().slice(0, 10)}.pdf`);
}
