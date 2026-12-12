import { designByDesignerToken } from "@/lib/designs";
import { BriefPdf } from "@/pdf/docs";
import { pdfResponse } from "@/pdf/kit";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const found = await designByDesignerToken((await params).token);
  if (!found) return new Response("Not found", { status: 404 });
  const { design: d, full } = found;
  return pdfResponse(<BriefPdf d={d} job={full.job} parts={full.parts} files={full.files} />, `${full.job.ref}-brief-R${d.n}.pdf`);
}
