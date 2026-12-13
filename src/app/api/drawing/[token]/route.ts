import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as t } from "@/db";
import { currentUser } from "@/lib/auth";
import { uploadOwnDrawing } from "@/lib/designs";
import { resolveFiles } from "@/lib/intake";

const body = z.object({
  files: z.array(z.object({ name: z.string().max(200), pathname: z.string().max(400), size: z.number().int().nonnegative() })).min(1, "Please add the drawing.").max(20),
  asTeam: z.boolean().optional(),
});

/** The customer (or the team) uploads a drawing straight onto a job at the drawing stage. The job's tracking token is the credential. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  const db = await getDb();
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.token, token) });
  if (!job) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 422 });
  if (!parsed.data.files.some((f) => /\.(dxf|pdf|dwg)$/i.test(f.name))) return NextResponse.json({ error: "Please add a DXF or PDF drawing." }, { status: 422 });
  const user = parsed.data.asTeam ? await currentUser() : null;
  try {
    const files = await resolveFiles("rfq", `${job.id}-own`, parsed.data.files);
    await uploadOwnDrawing(job.id, files.map(({ name, pathname, size, ext, dxf }) => ({ name, pathname, size, ext, dxf })), user ? `ops:${user}` : "customer");
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
