import "server-only";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { get, head } from "@vercel/blob";
import type { DxfInfo } from "@/db/schema";
import { analyzeDxf } from "./dxf";
import { extOf, uploadMode, type Kind } from "./files";

const hits = new Map<string, number[]>();

/** Best-effort per-instance rate limit: 8 submissions per 10 minutes per IP. */
export function rateLimited(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 8;
}

/**
 * Likely a bot: a link typed into the hidden honeypot field, or the form sent implausibly fast.
 * Browser autofill sometimes fills the hidden field with a real person's name or company, so plain text is not a sign of a bot.
 */
export const looksAutomated = (hp: string, startedAt: number) => /https?:\/\//i.test(hp) || Date.now() - startedAt < 2500;

async function readText(pathname: string) {
  if (uploadMode() !== "local") {
    const r = await get(pathname, { access: "private" });
    if (!r?.stream) throw new Error("missing");
    return await new Response(r.stream).text();
  }
  return readFile(path.join(process.cwd(), ".data", "uploads", pathname), "utf8");
}

async function sizeOf(pathname: string) {
  if (uploadMode() !== "local") return (await head(pathname)).size;
  return (await stat(path.join(process.cwd(), ".data", "uploads", pathname))).size;
}

/** Confirms each file belongs to this form draft and exists, and analyses DXF geometry server-side. */
export async function resolveFiles(kind: Kind, draftId: string, files: { name: string; pathname: string; size: number }[]) {
  const prefix = `${kind}/${draftId}/`;
  return Promise.all(
    files.map(async (f) => {
      if (!f.pathname.startsWith(prefix) || f.pathname.includes("..")) throw new Error("File does not belong to this form");
      const size = await sizeOf(f.pathname);
      const ext = extOf(f.name);
      let dxf: DxfInfo | null = null;
      if (ext === "dxf" && size < 25 * 1024 * 1024) {
        try {
          dxf = analyzeDxf(await readText(f.pathname));
        } catch (e) {
          console.warn("[dxf] could not analyse", f.name, (e as Error).message);
        }
      }
      return { key: f.pathname, name: f.name, pathname: f.pathname, size, ext, dxf };
    }),
  );
}
