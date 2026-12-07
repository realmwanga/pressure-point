import { createHmac, timingSafeEqual } from "node:crypto";
import { MAX_FILE_MB } from "./site";
import { safeFileName } from "./filename";
export { extOf, isAcceptedName, safeFileName, fmtBytes } from "./filename";

export type UploadedFile = { name: string; pathname: string; size: number };

export const uploadMode = (): "blob" | "local" =>
  process.env.BLOB_READ_WRITE_TOKEN ? "blob" : "local";

export const MAX_BYTES = MAX_FILE_MB * 1024 * 1024;

/** Upload folders are namespaced per form draft: `<kind>/<draftId>/<file>` */
export const DRAFT_RE = /^[a-z0-9-]{16,64}$/;
export const KINDS = ["rfq", "shops"] as const;
export type Kind = (typeof KINDS)[number];

export function pathFor(kind: Kind, draftId: string, name: string) {
  return `${kind}/${draftId}/${safeFileName(name)}`;
}

function secret() {
  const s = process.env.FILE_LINK_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("FILE_LINK_SECRET is not set");
    return "dev-only-secret";
  }
  return s;
}

export const sign = (pathname: string) =>
  createHmac("sha256", secret()).update(pathname).digest("base64url").slice(0, 32);

export function verify(pathname: string, sig: string) {
  const expected = Buffer.from(sign(pathname));
  const got = Buffer.from(sig);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** Permanent, unguessable link for the team (email + tracker). */
export function teamLink(baseUrl: string, pathname: string) {
  const u = new URL("/api/files", baseUrl);
  u.searchParams.set("p", pathname);
  u.searchParams.set("s", sign(pathname));
  return u.toString();
}
