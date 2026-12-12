/**
 * Customer pricing from shop cost. Pure functions, shared by the quote builder (live preview)
 * and the server (authoritative numbers). All money in integer cents.
 *
 * Rules (each one configurable in Ops → Settings):
 *  1. Unit price = shop unit cost × (1 + markup), rounded up to the price step.
 *  2. If the resulting margin on parts is below the minimum margin, markup is raised until it isn't.
 *  3. If the parts subtotal is below the minimum order value, a minimum-order line is added.
 *  4. Delivery is charged at the delivery price; its cost is tracked for margin.
 *  5. HST is applied to the subtotal (parts + delivery).
 */
export type PricingSettings = {
  markupPct: number;
  minMarginCents: number;
  minOrderCents: number;
  priceStepCents: number;
  taxPct: number;
  quoteValidDays: number;
  bufferDays: number;
  defaultDeliveryCents: number;
};

export const DEFAULT_PRICING: PricingSettings = {
  markupPct: 35,
  minMarginCents: 10000,
  minOrderCents: 25000,
  priceStepCents: 5,
  taxPct: 13,
  quoteValidDays: 14,
  bufferDays: 2,
  defaultDeliveryCents: 0,
};

export type PriceInputLine = {
  partId: string | null;
  label: string;
  qty: number;
  unitCostCents: number;
  /** Fixed customer unit price, bypassing markup. */
  overrideUnitCents?: number | null;
};

export type PricedLine = PriceInputLine & { unitCents: number; totalCents: number; override: boolean };

export type PriceResult = {
  lines: PricedLine[];
  costCents: number; // parts cost + extra shop charges + delivery cost
  partsCents: number;
  minOrderCents: number; // adjustment added, if any
  deliveryCents: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  marginCents: number;
  marginPct: number; // of subtotal
  effectiveMarkupPct: number;
  raisedForMinMargin: boolean;
};

const ceilTo = (n: number, step: number) => Math.ceil(n / Math.max(step, 1)) * Math.max(step, 1);

export function price(
  input: {
    lines: PriceInputLine[];
    markupPct: number;
    extraCostCents?: number; // shop setup / other charges, passed through with markup
    deliveryCostCents?: number;
    deliveryCents?: number;
  },
  s: PricingSettings,
): PriceResult {
  const extra = input.extraCostCents ?? 0;
  const lines = input.extraCostCents
    ? [...input.lines, { partId: null, label: "Setup & handling", qty: 1, unitCostCents: extra }]
    : input.lines;

  const run = (markup: number) =>
    lines.map<PricedLine>((l) => {
      const override = l.overrideUnitCents != null && Number.isFinite(l.overrideUnitCents);
      const unit = override ? l.overrideUnitCents! : ceilTo(l.unitCostCents * (1 + markup / 100), s.priceStepCents);
      return { ...l, unitCents: unit, totalCents: unit * l.qty, override };
    });

  const partsCost = lines.reduce((t, l) => t + l.unitCostCents * l.qty, 0);
  let markup = input.markupPct;
  let priced = run(markup);
  let parts = priced.reduce((t, l) => t + l.totalCents, 0);
  let raised = false;

  if (partsCost > 0 && parts - partsCost < s.minMarginCents && priced.some((l) => !l.override)) {
    // raise markup on non-overridden lines just enough to hit the minimum margin
    for (let i = 0; i < 400 && parts - partsCost < s.minMarginCents; i++) {
      markup += 0.5;
      priced = run(markup);
      parts = priced.reduce((t, l) => t + l.totalCents, 0);
    }
    raised = true;
  }

  const minOrder = parts > 0 && parts < s.minOrderCents ? s.minOrderCents - parts : 0;
  const delivery = input.deliveryCents ?? 0;
  const subtotal = parts + minOrder + delivery;
  const tax = Math.round((subtotal * s.taxPct) / 100);
  const cost = partsCost + (input.deliveryCostCents ?? 0);
  const margin = subtotal - cost;

  return {
    lines: priced,
    costCents: cost,
    partsCents: parts,
    minOrderCents: minOrder,
    deliveryCents: delivery,
    subtotalCents: subtotal,
    taxCents: tax,
    totalCents: subtotal + tax,
    marginCents: margin,
    marginPct: subtotal ? (margin / subtotal) * 100 : 0,
    effectiveMarkupPct: markup,
    raisedForMinMargin: raised,
  };
}

export const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
export const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
