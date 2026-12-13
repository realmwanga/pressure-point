import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { PDFDocument } from "pdf-lib";
import { uploadMode } from "@/lib/files";

/** Reads an uploaded file's bytes from Blob storage (or ./.data/uploads locally). */
async function readBytes(pathname: string): Promise<Uint8Array> {
  if (uploadMode() !== "local") {
    const r = await get(pathname, { access: "private" });
    if (!r?.stream) throw new Error("missing");
    return new Uint8Array(await new Response(r.stream).arrayBuffer());
  }
  return new Uint8Array(await readFile(path.join(process.cwd(), ".data", "uploads", pathname)));
}

export type Attachment = { label: string; pathname: string; ext: string };
const MAX_BYTES = 30 * 1024 * 1024;

/**
 * Loads the job's PDF drawings and photos so they can go at the back of a job packet.
 * Anything that can't be read (encrypted, damaged, too big, other formats) is listed as "download separately".
 */
export async function loadAttachments(files: Attachment[]) {
  const ok: { a: Attachment; bytes: Uint8Array }[] = [];
  const skipped: string[] = [];
  let total = 0;
  for (const a of files) {
    if (!["pdf", "png", "jpg", "jpeg"].includes(a.ext)) { skipped.push(a.label); continue; }
    try {
      const bytes = await readBytes(a.pathname);
      total += bytes.length;
      if (total > MAX_BYTES) { skipped.push(a.label); continue; }
      if (a.ext === "pdf") await PDFDocument.load(bytes, { ignoreEncryption: true }); // check it opens
      ok.push({ a, bytes });
    } catch {
      skipped.push(a.label);
    }
  }
  return { ok, skipped };
}

/** Appends PDFs (all pages) and photos (one per page, fitted to Letter) to the end of a rendered document. */
export async function appendAttachments(main: Uint8Array, items: { a: Attachment; bytes: Uint8Array }[]) {
  if (!items.length) return main;
  const out = await PDFDocument.load(main);
  for (const { a, bytes } of items) {
    try {
      if (a.ext === "pdf") {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      } else {
        const img = a.ext === "png" ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        const page = out.addPage([612, 792]);
        const m = 36, maxW = 612 - m * 2, maxH = 792 - m * 2 - 20;
        const s = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = img.width * s, h = img.height * s;
        page.drawImage(img, { x: (612 - w) / 2, y: m + (maxH - h) / 2, width: w, height: h });
        page.drawText(a.label, { x: m, y: 792 - m, size: 9 });
      }
    } catch {
      /* already checked on load; a file that still fails is left out */
    }
  }
  return out.save();
}
