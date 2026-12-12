/**
 * The laser shop profile: the choices a shop taps through on /join, and the
 * matching rules that turn that profile into "can this shop cut this job?".
 * Pure and client-safe, shared by the sign-up wizard, ops and the job router.
 */
import type { LaserMachine, MaterialKey } from "@/db/schema";

export const LASER_TYPES = ["Fiber", "CO2"] as const;
export const LASER_KW = ["Up to 3 kW", "4–6 kW", "8–12 kW", "15 kW +"] as const;

/** Bed sizes with their usable sheet in mm (short × long side). */
export const BEDS = [
  { label: "4 × 8 ft", mm: [1220, 2440] },
  { label: "5 × 10 ft", mm: [1525, 3050] },
  { label: "6 × 12 ft", mm: [1830, 3660] },
  { label: "Bigger", mm: [2500, 6000] },
] as const;

export const MATERIAL_ROWS: { key: MaterialKey; label: string }[] = [
  { key: "mild", label: "Mild steel" },
  { key: "stainless", label: "Stainless" },
  { key: "aluminum", label: "Aluminum" },
  { key: "galv", label: "Galvanized" },
];

/** Max thickness choices, thinnest first. "No" means they don't cut it. */
export const MAX_THICKNESS = [
  { label: "No", mm: 0 },
  { label: "10 ga", mm: 3.5 },
  { label: "1/4″", mm: 6.4 },
  { label: "3/8″", mm: 9.6 },
  { label: "1/2″", mm: 12.8 },
  { label: "3/4″", mm: 19.2 },
  { label: "1″ +", mm: 40 },
] as const;

export const EXTRAS = ["Bending", "Deburring / tumbling", "Tapping / countersinking", "Welding", "Powder coat"] as const;
export const STOCK = ["Most common sheet", "Some", "We buy per job"] as const;
export const HOURS = ["Under 10 hrs / week", "10–30 hrs / week", "30+ hrs / week"] as const;
export const TURNAROUND = ["1–2 days", "3–5 days", "1–2 weeks"] as const;
export const DELIVERS = ["We can deliver locally", "Pickup only"] as const;
export const PAYOUT = ["Interac e-Transfer", "Direct deposit", "Cheque"] as const;

/** The partner deal, in the words shops see before they agree. Draft until the shop terms are signed off. */
export const SHOP_DEAL = [
  ["One price, whole job.", "We text you a job. You send one price and a ship date. Your price holds for 14 days."],
  ["Our customer, not yours.", "You never see who the parts are for. Please don’t contact or sell to them directly."],
  ["Cut to the file.", "Parts are cut 1:1 to our files, standard laser tolerances. If a part is wrong because of the cut, the remake is on you."],
  ["No invoices. Paid in 7 days.", "We write your invoice for you (self-billing) and pay within 7 days of pickup."],
] as const;

/* ---------------- matching ---------------- */

export function materialKey(material: string | null | undefined): MaterialKey | null {
  const m = (material ?? "").toLowerCase();
  if (m.startsWith("mild")) return "mild";
  if (m.startsWith("stainless")) return "stainless";
  if (m.startsWith("alum")) return "aluminum";
  if (m.startsWith("galv")) return "galv";
  return null;
}

/** "3/16" (4.8 mm)" → 4.8. Unknown → null. */
export function thicknessMm(thickness: string | null | undefined): number | null {
  const m = (thickness ?? "").match(/([\d.]+)\s*mm/);
  return m ? Number(m[1]) : null;
}

export const maxMm = (label: string | undefined) => MAX_THICKNESS.find((t) => t.label === label)?.mm ?? 0;

export function bedMm(laser: LaserMachine | null | undefined): readonly [number, number] | null {
  return BEDS.find((b) => b.label === laser?.bed)?.mm ?? null;
}

export type FitPart = { idx: number; material: string | null; thickness: string | null; width?: number; height?: number };
export type MatchShop = {
  id: string; name: string; city: string | null; status: string; available: boolean; processes: string[];
  laser: LaserMachine | null; maxThickness: Partial<Record<MaterialKey, string>>;
};
export type Fit = { ok: string[]; problems: string[]; unknown: string[]; fits: boolean };

const short = (s: string | null) => (s ?? "").replace(/\s*\(.*\)/, "");

/** Can this shop cut every part? Returns plain-language reasons for the ops screen. */
export function fitFor(shop: MatchShop, parts: FitPart[]): Fit {
  const ok: string[] = [], problems: string[] = [], unknown: string[] = [];
  const profiled = Object.keys(shop.maxThickness).length > 0;
  const seen = new Set<string>();
  for (const p of parts) {
    const key = materialKey(p.material);
    const mm = thicknessMm(p.thickness);
    const tag = `${short(p.material)} ${short(p.thickness)}`.trim();
    if (seen.has(tag)) continue;
    seen.add(tag);
    if (!key || mm == null || !profiled) { unknown.push(tag || `Part ${p.idx}`); continue; }
    const max = maxMm(shop.maxThickness[key]);
    if (max === 0) problems.push(`No ${MATERIAL_ROWS.find((r) => r.key === key)!.label.toLowerCase()}`);
    else if (mm > max) problems.push(`${tag} is over their ${shop.maxThickness[key]} max`);
    else ok.push(tag);
  }
  const bed = bedMm(shop.laser);
  const sized = parts.filter((p) => p.width && p.height);
  if (bed && sized.length) {
    const big = sized.find((p) => {
      const [a, b] = [Math.min(p.width!, p.height!), Math.max(p.width!, p.height!)];
      return a > bed[0] - 20 || b > bed[1] - 20;
    });
    if (big) problems.push(`Part ${big.idx} won’t fit a ${shop.laser!.bed} bed`);
    else ok.push(`Fits ${shop.laser!.bed} bed`);
  }
  if (!shop.available) problems.push("Busy this week");
  return { ok, problems, unknown, fits: problems.length === 0 };
}

/** Approved laser shops ranked for a job: fitting and available first, then most fully profiled. */
export function rankShops<S extends MatchShop>(shops: S[], parts: FitPart[]) {
  return shops
    .filter((s) => s.status === "approved" && s.processes.includes("laser-cutting"))
    .map((s) => ({ shop: s, fit: fitFor(s, parts) }))
    .sort((a, b) =>
      Number(b.fit.fits) - Number(a.fit.fits) ||
      a.fit.problems.length - b.fit.problems.length ||
      a.fit.unknown.length - b.fit.unknown.length ||
      a.shop.name.localeCompare(b.shop.name));
}

/* ---------------- display helpers ---------------- */

export function laserSummary(l: LaserMachine | null | undefined) {
  if (!l) return null;
  return [l.type, l.kw, l.bed && `${l.bed} bed`].filter(Boolean).join(" · ");
}

export function thicknessSummary(t: Partial<Record<MaterialKey, string>>) {
  return MATERIAL_ROWS.filter((r) => t[r.key] && t[r.key] !== "No").map((r) => `${r.label} ${t[r.key]}`).join(" · ");
}

/** Split one shop total across parts, weighted by cut length and pierces where we have DXFs, else by quantity. */
export function splitTotal(parts: { id: string; quantity: number; cut?: number; pierces?: number }[], totalCents: number) {
  const w = parts.map((p) => (p.cut ? (p.cut + 20 * (p.pierces ?? 0)) * p.quantity : 0));
  const useGeo = w.every((x) => x > 0);
  const weights = useGeo ? w : parts.map((p) => p.quantity);
  const sum = weights.reduce((s, x) => s + x, 0) || 1;
  const lines = parts.map((p, i) => ({ partId: p.id, unitCents: Math.floor((totalCents * weights[i]) / sum / p.quantity) }));
  const allocated = lines.reduce((s, l, i) => s + l.unitCents * parts[i].quantity, 0);
  return { lines, extraCents: totalCents - allocated };
}

/** sms: link that opens the phone's messages app with the text filled in. */
export function smsHref(phone: string | null | undefined, body: string) {
  const num = (phone ?? "").replace(/[^\d+]/g, "");
  return `sms:${num}?&body=${encodeURIComponent(body)}`;
}
