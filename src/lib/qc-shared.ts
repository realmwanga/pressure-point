/**
 * PP-QC rules shared by the server and the shop-floor page (no server imports here).
 *
 * Three results, as Jake described them:
 *   exact  green double check: on target within the gauge's resolution
 *   ok     green with an orange check: off target but inside the tolerance
 *   out    red cross: outside the tolerance, puts the job on quality hold
 */
export type Unit = "mm" | "in";
export type Result = "exact" | "ok" | "out";

/** Defaults for laser-cut parts when the drawing gives no tolerance. Jake to confirm with a shop. */
export const QC_DEFAULTS: Record<Unit, { tol: number; exact: number; step: number; digits: number }> = {
  mm: { tol: 0.25, exact: 0.02, step: 0.01, digits: 2 },
  in: { tol: 0.01, exact: 0.001, step: 0.0005, digits: 4 },
};
/** Sheet thickness: ± this share of the nominal (mill tolerance, not the laser). */
export const THICKNESS_TOL = 0.1;
export const DEFAULT_SAMPLES = 3;

type Spec = { nominal: number; tolMinus: number; tolPlus: number; exact: number };

export function classify(c: Spec, value: number): Result {
  const d = value - c.nominal;
  const eps = 1e-9;
  if (Math.abs(d) <= c.exact + eps) return "exact";
  if (d >= -c.tolMinus - eps && d <= c.tolPlus + eps) return "ok";
  return "out";
}

export const fmtVal = (v: number, unit: Unit) => v.toFixed(QC_DEFAULTS[unit].digits).replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1");
export const fmtTol = (c: Spec, unit: Unit) =>
  c.tolMinus === c.tolPlus ? `±${fmtVal(c.tolPlus, unit)}` : `+${fmtVal(c.tolPlus, unit)} / −${fmtVal(c.tolMinus, unit)}`;
export const limits = (c: Spec, unit: Unit) => `${fmtVal(c.nominal - c.tolMinus, unit)} to ${fmtVal(c.nominal + c.tolPlus, unit)} ${unit}`;

/** Names for the pieces measured: first, middle, last. */
export function sampleLabels(n: number) {
  if (n <= 1) return ["Piece"];
  if (n === 2) return ["First", "Last"];
  if (n === 3) return ["First", "Middle", "Last"];
  return Array.from({ length: n }, (_, i) => `#${i + 1}`);
}

export const letter = (i: number) => String.fromCharCode(65 + (i % 26));

export const STAGES = [
  { key: "first", label: "First part off the machine" },
  { key: "finished", label: "Finished parts" },
  { key: "packed", label: "Packed / on the skid" },
  { key: "problem", label: "A problem" },
] as const;

export const DECISIONS = {
  corrected: "Corrected by the shop (mistyped reading)",
  remake: "Remake: start over and make them right",
  rework: "Rework the parts, then measure again",
  accept: "Accept as is (customer agreed)",
  remeasure: "Measure again",
} as const;
