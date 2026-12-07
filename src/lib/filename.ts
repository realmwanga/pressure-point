import { acceptedExtensions } from "./site";

export const extOf = (name: string) => (name.split(".").pop() ?? "").toLowerCase();
export const isAcceptedName = (name: string) => acceptedExtensions.includes(extOf(name));

export function safeFileName(name: string) {
  const base = name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "_").slice(-120);
  return base || "file";
}

export const fmtBytes = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
