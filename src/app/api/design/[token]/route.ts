import { NextResponse } from "next/server";
import { z } from "zod";
import { designByDesignerToken, submitDrawing } from "@/lib/designs";
import { resolveFiles } from "@/lib/intake";

const body = z.object({
  note: z.string().max(3000).default(""),
  files: z.array(z.object({ name: z.string().max(200), pathname: z.string().max(400), size: z.number().int().nonnegative() })).min(1, "Please add the drawing.").max(20),
});

/** The designer sends back the drawing for one round. The token in the URL is the only credential. */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await designByDesignerToken(token);
  if (!found) return NextResponse.json({ error: "This link isn't valid." }, { status: 404 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 422 });
  try {
    const files = await resolveFiles("design", `${found.design.id}-design`, parsed.data.files);
    await submitDrawing(token, files.map(({ name, pathname, size, ext, dxf }) => ({ name, pathname, size, ext, dxf })), parsed.data.note.trim());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
