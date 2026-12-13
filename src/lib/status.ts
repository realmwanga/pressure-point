import type { JobStatus } from "@/db/schema";

export const PIPELINE: { key: JobStatus; label: string; customer: string; hint: string }[] = [
  { key: "new", label: "New RFQ", customer: "Received", hint: "Review package, request shop quotes" },
  { key: "drawing", label: "Drawing", customer: "Drawing", hint: "No drawing: designer prices it, customer pays and approves" },
  { key: "quoting", label: "Shop quoting", customer: "Being quoted", hint: "Waiting on shop prices" },
  { key: "quoted", label: "Quote sent", customer: "Quote ready", hint: "Waiting on customer" },
  { key: "ordered", label: "Ordered", customer: "Order confirmed", hint: "PO in, shop awarded" },
  { key: "in_production", label: "In production", customer: "In production", hint: "Being cut" },
  { key: "ready", label: "Ready", customer: "Ready", hint: "Cut, inspected, ready to move" },
  { key: "shipped", label: "Shipped", customer: "On the way", hint: "In transit" },
  { key: "delivered", label: "Delivered", customer: "Delivered", hint: "Done" },
];

export const CLOSED: { key: JobStatus; label: string; customer: string }[] = [
  { key: "lost", label: "Lost", customer: "Closed" },
  { key: "cancelled", label: "Cancelled", customer: "Cancelled" },
];

export const statusLabel = (s: JobStatus) =>
  PIPELINE.find((p) => p.key === s)?.label ?? CLOSED.find((p) => p.key === s)?.label ?? s;
export const customerLabel = (s: JobStatus) =>
  PIPELINE.find((p) => p.key === s)?.customer ?? CLOSED.find((p) => p.key === s)?.customer ?? s;
export const stageIndex = (s: JobStatus) => PIPELINE.findIndex((p) => p.key === s);
/** The stages a job goes through: the drawing step only shows for jobs that needed one. */
export const pipelineFor = (withDrawing: boolean) => PIPELINE.filter((p) => withDrawing || p.key !== "drawing");
/** Where a job sits on its steps. After the drawing is approved the job is "new" again (ready for a shop), shown as past the drawing. */
export const stageAt = (steps: { key: JobStatus }[], status: JobStatus, drawingApproved: boolean) => {
  const d = steps.findIndex((p) => p.key === "drawing");
  if (status === "new" && drawingApproved && d >= 0) return d + 1;
  return steps.findIndex((p) => p.key === status);
};

export const ACTIVE: JobStatus[] = ["new", "drawing", "quoting", "quoted", "ordered", "in_production", "ready", "shipped"];

export const MATERIALS = [
  "Mild steel (A36 / 44W)",
  "Mild steel, HRPO",
  "Stainless 304",
  "Stainless 316",
  "Aluminum 5052",
  "Aluminum 6061",
  "Galvanized / galvanneal",
  "Other (note below)",
  "Not sure (help me choose)",
];

export const THICKNESSES = [
  "24 ga (0.6 mm)", "22 ga (0.8 mm)", "20 ga (0.9 mm)", "18 ga (1.2 mm)", "16 ga (1.5 mm)", "14 ga (1.9 mm)",
  "12 ga (2.7 mm)", "11 ga (3.0 mm)", "10 ga (3.4 mm)", "3/16\" (4.8 mm)", "1/4\" (6.4 mm)", "5/16\" (7.9 mm)",
  "3/8\" (9.5 mm)", "1/2\" (12.7 mm)", "5/8\" (15.9 mm)", "3/4\" (19.1 mm)", "1\" (25.4 mm)", "Other", "Not sure (help me choose)",
];

export const FINISHES = ["As cut", "Deburred", "Deburred + grained", "Need powder coat (quote separately)"];
