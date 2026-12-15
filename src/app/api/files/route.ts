import { readFile } from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { uploadMode, verify } from "@/lib/files";

/** Team download link. Access is by HMAC-signed link only (sent in the notification email / tracker). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const p = url.searchParams.get("p") ?? "";
  const s = url.searchParams.get("s") ?? "";
  if (!p || !s || p.includes("..") || !verify(p, s)) return new Response("Not found", { status: 404 });

  // Optional display name (used on shop pages so the customer's own file names don't leak). Not part of the signature.
  const n = (url.searchParams.get("n") ?? "").replace(/[^\w.-]/g, "").slice(0, 80);
  const filename = n || p.split("/").pop()!.replace(/"/g, "");
  // QC photos can be shown in the page (JPG/PNG only); everything else always downloads.
  const img = url.searchParams.get("i") === "1" ? (/\.png$/i.test(p) ? "image/png" : /\.jpe?g$/i.test(p) ? "image/jpeg" : null) : null;
  const headers = {
    "Content-Disposition": `${img ? "inline" : "attachment"}; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  };

  if (uploadMode() !== "local") {
    const result = await get(p, { access: "private" });
    if (!result || result.statusCode !== 200 || !result.stream) return new Response("Not found", { status: 404 });
    return new Response(result.stream, {
      headers: { ...headers, "Content-Type": img ?? (result.blob.contentType || "application/octet-stream") },
    });
  }
  try {
    const buf = await readFile(path.join(process.cwd(), ".data", "uploads", p));
    return new Response(new Uint8Array(buf), { headers: { ...headers, "Content-Type": img ?? "application/octet-stream" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
