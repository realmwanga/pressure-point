import { currentUser } from "@/lib/auth";
import { designByApprovalToken } from "@/lib/designs";
import { DrawingPdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  // The team can export a drawing before it goes to the customer; the customer only sees rounds sent to them.
  const found = await designByApprovalToken((await params).token);
  if (!found) return new Response("Not found", { status: 404 });
  const { design: d, full } = found;
  const showFiles = !!(await currentUser()) || ["customer", "approved", "changes"].includes(d.status);
  return pdfResponse(<DrawingPdf d={d} job={full.job} customer={full.customer} parts={full.parts} showFiles={showFiles} />, `${full.job.ref}-drawing-V${d.n}.pdf`);
}
