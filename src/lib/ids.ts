import { randomBytes } from "node:crypto";

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** e.g. RFQ-261204-K7QM — date-sortable, short enough to say on the phone. */
export function refId(prefix: string) {
  const d = new Date();
  const ymd = d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" }).replace(/-/g, "").slice(2);
  const bytes = randomBytes(4);
  const tail = Array.from(bytes, (b) => ALPHA[b % ALPHA.length]).join("");
  return `${prefix}-${ymd}-${tail}`;
}
