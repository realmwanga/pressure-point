/**
 * A nested laser-cutting sheet: parts laid out on plate, with the cut path being traced
 * on the first part and the numbers our DXF analyser pulls from it.
 * All geometry is computed, so dimensions on the drawing are true to the shapes.
 */
type P = [number, number];

const f = (n: number) => +n.toFixed(2);
const circle = (cx: number, cy: number, r: number) =>
  `M${f(cx + r)},${f(cy)}A${r},${r} 0 1 0 ${f(cx - r)},${f(cy)}A${r},${r} 0 1 0 ${f(cx + r)},${f(cy)}Z`;
const rrect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
const slot = (x0: number, x1: number, y: number, r: number) =>
  `M${x0},${y - r}H${x1}A${r},${r} 0 0 1 ${x1},${y + r}H${x0}A${r},${r} 0 0 1 ${x0},${y - r}Z`;
const poly = (pts: P[]) => "M" + pts.map((p) => p.join(",")).join("L") + "Z";

/** The demo plate: 200 × 120, R10 corners, 4 × Ø10, Ø40, 60 × 14 slot (same as our DXF fixture). */
function plate(ox: number, oy: number, s: number) {
  const X = (v: number) => f(ox + v * s), Y = (v: number) => f(oy + v * s);
  return {
    outer: rrect(X(0), Y(0), 200 * s, 120 * s, 10 * s),
    inner: [
      circle(X(15), Y(15), 5 * s), circle(X(185), Y(15), 5 * s), circle(X(15), Y(105), 5 * s), circle(X(185), Y(105), 5 * s),
      circle(X(140), Y(60), 20 * s), slot(X(30), X(90), Y(60), 7 * s),
    ],
  };
}

function flange(cx: number, cy: number, R: number) {
  const holes = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    return circle(cx + Math.cos(a) * R * 0.72, cy + Math.sin(a) * R * 0.72, R * 0.09);
  });
  return { outer: circle(cx, cy, R), inner: [circle(cx, cy, R * 0.38), ...holes] };
}

function gusset(x: number, y: number, w: number, h: number, flip: boolean) {
  const c = 10;
  const pts: P[] = flip
    ? [[x + w, y + h], [x + c, y + h], [x, y + h - c], [x + w, y]]
    : [[x, y], [x + w - c, y], [x + w, y + c], [x, y + h]];
  const hx = flip ? x + w * 0.72 : x + w * 0.28, hy = flip ? y + h * 0.72 : y + h * 0.28;
  return { outer: poly(pts), inner: [circle(hx, hy, 6)] };
}

function strip(x: number, y: number, w: number, h: number) {
  const n = 6;
  return {
    outer: rrect(x, y, w, h, 4),
    inner: Array.from({ length: n }, (_, i) => circle(x + 22 + (i * (w - 44)) / (n - 1), y + h / 2, 5)),
  };
}

export function HeroDrawing() {
  const SX = 24, SY = 28, SW = 512, SH = 330; // sheet
  const s = 1.05;
  const A = plate(SX + 16, SY + 16, s);
  const B = plate(SX + 16, SY + 16 + 120 * s + 10, s);
  const C = flange(SX + 16 + 200 * s + 74, SY + 16 + 64, 62);
  const D = gusset(SX + 16 + 200 * s + 12, SY + 150, 118, 92, false);
  const E = gusset(SX + 16 + 200 * s + 12 + 8, SY + 150 + 4, 118, 92, true);
  const F = strip(SX + 16, SY + 16 + 240 * s + 20, 200 * s + 130, 30);
  const G = flange(SX + SW - 58, SY + 74, 40);
  const H = gusset(SX + SW - 100, SY + 150, 82, 112, false);
  const shapes = [B, C, D, E, F, G, H];

  const cut = [A.outer, ...A.inner];
  const cutDelay = (i: number) => (i === 0 ? "1s" : `${2.7 + (i - 1) * 0.28}s`);
  const cutDur = (i: number) => (i === 0 ? "1.6s" : "0.32s");

  return (
    <svg className="drawing" viewBox="0 0 560 470" role="img" aria-labelledby="hd-t">
      <title id="hd-t">A nested sheet of laser-cut steel parts, with the cut path traced on one part</title>
      <defs>
        <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V7" stroke="var(--ink)" strokeWidth="0.6" opacity="0.13" />
        </pattern>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* sheet */}
      <g className="fade" style={{ animationDelay: "0s" }}>
        <rect x={SX} y={SY} width={SW} height={SH} fill="url(#hatch)" stroke="var(--ink)" strokeWidth="1.4" />
        <text className="txt" x={SX} y={SY - 10}>SHEET 1/3 · 3/16″ A36 · 48 × 30 IN</text>
        <text className="txt-a" x={SX + SW} y={SY - 10} textAnchor="end">NEST 87%</text>
      </g>

      {/* nested parts (already cut) */}
      <g>
        {shapes.map((sh, i) => (
          <g key={i} className="fade" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
            <path d={[sh.outer, ...sh.inner].join("")} fill="var(--paper)" fillRule="evenodd" stroke="var(--ink)" strokeWidth="1.1" />
          </g>
        ))}
      </g>

      {/* part being cut */}
      <path d={[A.outer, ...A.inner].join("")} fill="var(--paper)" fillRule="evenodd" className="fade" style={{ animationDelay: "0.1s" }} />
      <g>
        {cut.map((d, i) => (
          <path key={`g${i}`} d={d} className="hid" />
        ))}
      </g>
      <g filter="url(#glow)">
        {cut.map((d, i) => (
          <path
            key={i}
            d={d}
            pathLength={1}
            className="cutline"
            style={{ animationDelay: cutDelay(i), animationDuration: cutDur(i) }}
          />
        ))}
      </g>
      <g className="head" style={{ offsetPath: `path("${A.outer}")` } as React.CSSProperties}>
        <circle r="9" fill="none" stroke="var(--accent)" strokeWidth="1" />
        <circle r="2.6" fill="var(--accent)" />
        <path d="M-15 0H-11M11 0H15M0 -15V-11M0 11V15" stroke="var(--accent)" strokeWidth="1" />
      </g>

      {/* dimensions on part A */}
      <g className="fade" style={{ animationDelay: "1.6s" }}>
        <path className="dim" d={`M${SX + 16},${SY + 8}V${SY + 2}M${f(SX + 16 + 200 * s)},${SY + 8}V${SY + 2}`} />
      </g>

      {/* readout */}
      <g className="fade" style={{ animationDelay: "4.4s" }} transform="translate(300 372)">
        <rect width="236" height="86" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.4" />
        <path className="dim" d="M0 26H236M118 26V86M0 56H236" />
        <text className="txt" x="10" y="17" style={{ fontWeight: 600, fill: "var(--ink)" }}>PLATE-120.DXF</text>
        <text className="txt-a" x="226" y="17" textAnchor="end">● READ</text>
        <text className="txt" x="10" y="45">SIZE 200 × 120</text>
        <text className="txt" x="128" y="45">PIERCES 7</text>
        <text className="txt" x="10" y="75">CUT 1 038 MM</text>
        <text className="txt" x="128" y="75">QTY 250</text>
      </g>
      <g className="fade" style={{ animationDelay: "4.2s" }}>
        <path className="dim" d={`M${f(SX + 16 + 170 * s)},${f(SY + 16 + 118 * s)} L${f(SX + 16 + 170 * s)},${SY + SH + 26} L300,${SY + SH + 26}`} />
        <circle cx={f(SX + 16 + 170 * s)} cy={f(SY + 16 + 118 * s)} r="2" className="arw" />
      </g>
    </svg>
  );
}
