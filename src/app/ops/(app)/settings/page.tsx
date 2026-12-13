import { getPricing } from "@/lib/jobs";
import { money } from "@/lib/money";
import { price } from "@/lib/pricing";
import { saveDesignerAction, savePricingAction } from "../../actions";
import { getDesigner } from "@/lib/designs";

export const metadata = { title: "Pricing" };

const d = (c: number) => (c / 100).toFixed(2);

export default async function Settings() {
  const [s, designer] = await Promise.all([getPricing(), getDesigner()]);
  const ex = price({ lines: [{ partId: "x", label: "Bracket", qty: 50, unitCostCents: 420, overrideUnitCents: null }], markupPct: s.markupPct, extraCostCents: 0, deliveryCostCents: 0, deliveryCents: s.defaultDeliveryCents }, s);
  const small = price({ lines: [{ partId: "x", label: "Plate", qty: 4, unitCostCents: 1150, overrideUnitCents: null }], markupPct: s.markupPct, extraCostCents: 0, deliveryCostCents: 0, deliveryCents: 0 }, s);

  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <p className="olabel">Rules every quote starts from</p>
          <h1 className="otitle">Pricing</h1>
        </div>
      </div>
      <p className="osec__lead">These are defaults. Each quote can still be changed line by line before it goes out. Changes apply to new quotes only; quotes already sent keep their numbers.</p>

      <div className="split2">
        <form action={savePricingAction} className="setform">
          <div className="setgroup">
            <h3>Margin</h3>
            <p>Customer unit price = shop unit cost × (1 + markup), rounded up to the price step. If a job’s margin falls below the minimum, markup is raised in half-point steps until it clears.</p>
            <div className="grid g-3">
              <label className="field"><span>Default markup %</span><input name="markupPct" className="input" inputMode="decimal" defaultValue={s.markupPct} required /></label>
              <label className="field"><span>Minimum margin per job $</span><input name="minMargin" className="input" inputMode="decimal" defaultValue={d(s.minMarginCents)} required /></label>
              <label className="field"><span>Round unit prices up to ¢</span><input name="priceStep" className="input" inputMode="decimal" defaultValue={d(s.priceStepCents)} required /></label>
            </div>
          </div>
          <div className="setgroup">
            <h3>Order</h3>
            <p>Parts totals under the minimum get a “minimum order” line that tops them up.</p>
            <div className="grid g-3">
              <label className="field"><span>Minimum order $</span><input name="minOrder" className="input" inputMode="decimal" defaultValue={d(s.minOrderCents)} required /></label>
              <label className="field"><span>Default delivery charge $</span><input name="defaultDelivery" className="input" inputMode="decimal" defaultValue={d(s.defaultDeliveryCents)} /></label>
              <label className="field"><span>HST %</span><input name="taxPct" className="input" inputMode="decimal" defaultValue={s.taxPct} required /></label>
            </div>
          </div>
          <div className="setgroup">
            <h3>Time</h3>
            <div className="grid g-2">
              <label className="field"><span>Quotes valid for (days)</span><input name="quoteValidDays" className="input" inputMode="numeric" defaultValue={s.quoteValidDays} required /></label>
              <label className="field"><span>Buffer on shop lead time (working days)</span><input name="bufferDays" className="input" inputMode="numeric" defaultValue={s.bufferDays} required /></label>
            </div>
          </div>
          <div><button className="obtn obtn--accent">Save pricing</button></div>
        </form>

        <aside className="jside" style={{ marginTop: 0 }}>
          <form action={saveDesignerAction} className="card" id="designer">
            <span className="olabel">Designer</span>
            <p className="small muted" style={{ margin: 0 }}>Gets the brief automatically when an RFQ comes in without a drawing, prices it, and uploads the drawing from a private link. No login. The customer pays us the designer&rsquo;s price plus the markup below.</p>
            <label className="field"><span>Name</span><input name="name" className="input" defaultValue={designer.name} /></label>
            <label className="field"><span>Email</span><input name="email" type="email" className="input" defaultValue={designer.email} /></label>
            <label className="field"><span>Our markup on drawings %</span><input name="markupPct" className="input" inputMode="decimal" defaultValue={designer.markupPct} /></label>
            <button className="obtn obtn--ghost obtn--xs">Save designer</button>
          </form>
          <div className="card">
            <span className="olabel">What this does to a typical job</span>
            <div className="example">
              50 brackets, shop charges $4.20 ea<br />
              → we charge <b>{money(ex.lines[0].unitCents)}</b> ea, <b>{money(ex.subtotalCents)}</b> total<br />
              → margin <b>{money(ex.marginCents)}</b> ({ex.marginPct.toFixed(0)}%){ex.raisedForMinMargin ? " · raised to the minimum" : ""}
            </div>
          </div>
          <div className="card">
            <span className="olabel">And a small one</span>
            <div className="example">
              4 plates, shop charges $11.50 ea<br />
              → <b>{money(small.subtotalCents)}</b> before HST{small.minOrderCents ? ` (incl. ${money(small.minOrderCents)} min-order top-up)` : ""}<br />
              → margin <b>{money(small.marginCents)}</b> ({small.marginPct.toFixed(0)}%), effective markup {small.effectiveMarkupPct.toFixed(0)}%
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
