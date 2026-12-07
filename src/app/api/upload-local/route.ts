import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { DRAFT_RE, KINDS, MAX_BYTES, isAcceptedName, pathFor, uploadMode, type Kind } from "@/lib/files";

/** Development fallback used when no Blob store is configured. Writes to ./.data/uploads. */
export async function POST(request: Request) {
  if (uploadMode() !== "local") return NextResponse.json({ error: "Not available" }, { status: 404 });
  const form = await request.formData();
  const file = form.get("file");
  const kind = String(form.get("kind"));
  const draftId = String(form.get("draftId"));
  if (!(file instanceof File) || !KINDS.includes(kind as Kind) || !DRAFT_RE.test(draftId))
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (!isAcceptedName(file.name)) return NextResponse.json({ error: "That file type isn't accepted" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is too large" }, { status: 413 });

  const pathname = pathFor(kind as Kind, draftId, file.name);
  const abs = path.join(process.cwd(), ".data", "uploads", pathname);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ pathname, size: file.size });
}
