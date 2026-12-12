import type { DxfInfo } from "@/db/schema";
import { fmtIn, fmtMm } from "@/lib/dxf";

/** Scaled, dimensioned preview of a DXF part. Pure SVG, works in server and client components. */
export function PartPreview({ dxf, compact = false, label }: { dxf: DxfInfo; compact?: boolean; label?: string }) {
  const w = Math.max(dxf.width, 1e-3), h = Math.max(dxf.height, 1e-3);
  const pad = Math.max(w, h) * 0.12;
  return (
    <figure className={`pp${compact ? " pp--compact" : ""}`}>
      <div className="pp__canvas">
        <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Part outline ${fmtMm(w)} by ${fmtMm(h)}`}>
          <path d={dxf.path} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {!compact && (
            <g className="pp__dims">
              <path d={`M0,${h + pad * 0.45}H${w}M0,${h + pad * 0.3}V${h + pad * 0.6}M${w},${h + pad * 0.3}V${h + pad * 0.6}`} />
              <path d={`M${w + pad * 0.45},0V${h}M${w + pad * 0.3},0H${w + pad * 0.6}M${w + pad * 0.3},${h}H${w + pad * 0.6}`} />
            </g>
          )}
        </svg>
        {!compact && (
          <>
            <span className="pp__w">{fmtMm(w)}</span>
            <span className="pp__h">{fmtMm(h)}</span>
          </>
        )}
      </div>
      <figcaption className="pp__stats">
        {label && <span className="pp__label">{label}</span>}
        <span><b>{fmtMm(w)} × {fmtMm(h)}</b><i>{fmtIn(w)} × {fmtIn(h)}</i></span>
        <span><b>{fmtMm(dxf.cutLength)}</b><i>cut length</i></span>
        <span><b>{dxf.pierces}</b><i>pierce{dxf.pierces === 1 ? "" : "s"}</i></span>
        {dxf.units.startsWith("unitless") && <span className="pp__warn">No units in file: assumed mm. Check the size.</span>}
      </figcaption>
    </figure>
  );
}
