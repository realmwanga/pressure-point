import { head } from "@vercel/blob";
import { teamLink, uploadMode, type Kind } from "./files";
import type { FileLink } from "./store";

const hits = new Map<string, number[]>();

/** Best-effort per-instance rate limit: 6 submissions per 10 minutes per IP. */
export function rateLimited(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 6;
}

/** Likely a bot: honeypot filled, or the form was submitted implausibly fast. */
export const looksAutomated = (hp: string, startedAt: number) => hp !== "" || Date.now() - startedAt < 2500;

export function baseUrl(request: Request) {
  return process.env.NEXT_PUBLIC_SITE_URL && process.env.VERCEL_ENV === "production"
    ? process.env.NEXT_PUBLIC_SITE_URL
    : new URL(request.url).origin;
}

/** Confirms each file belongs to this form draft (and exists, for Blob) and returns signed team links. */
export async function resolveFiles(
  request: Request,
  kind: Kind,
  draftId: string,
  files: { name: string; pathname: string; size: number }[],
): Promise<FileLink[]> {
  const prefix = `${kind}/${draftId}/`;
  const origin = baseUrl(request);
  return Promise.all(
    files.map(async (f) => {
      if (!f.pathname.startsWith(prefix) || f.pathname.includes("..")) throw new Error("File does not belong to this form");
      let size = f.size;
      if (uploadMode() === "blob") size = (await head(f.pathname)).size;
      return { name: f.name, size, url: teamLink(origin, f.pathname) };
    }),
  );
}
