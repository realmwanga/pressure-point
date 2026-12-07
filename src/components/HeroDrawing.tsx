/**
 * Isometric line drawing of a formed L-bracket with dimensions and a
 * title block. Geometry is computed, not hand-drawn, so it stays exact.
 */
type V = [number, number, number];

const S = 1.12; // scale
const OX = 250;
const OY = 92;
const C = Math.cos(Math.PI / 6);

const P = ([x, y, z]: V): [number, number] => [
  +(OX + (x - y) * C * S).toFixed(2),
  +(OY + (x + y) * 0.5 * S - z * S).toFixed(2),
];
const poly = (pts: V[], close = true) =>
  "M" + pts.map((p) => P(p).join(",")).join("L") + (close ? "Z" : "");

const L = 220; // length (x)
const D = 120; // base depth (y)
const H = 150; // upright height (z)
const T = 10; // thickness

const circle = (cx: number, cy: number, z: number, r: number) => {
  const pts: V[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]);
  }
  return poly(pts);
};

const slot = (cx: number, zc: number, w: number, r: number) => {
  // slot on the upright front face (y = T), horizontal, length w between arc centres
  const pts: V[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI;
    pts.push([cx + w / 2 + r * Math.cos(a), T, zc + r * Math.sin(a)]);
  }
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI / 2 + (i / 16) * Math.PI;
    pts.push([cx - w / 2 + r * Math.cos(a), T, zc + r * Math.sin(a)]);
  }
  return poly(pts);
};

const Dim = ({ a, b, label, off }: { a: [number, number]; b: [number, number]; label: string; off: [number, number] }) => {
  const mx = (a[0] + b[0]) / 2 + off[0];
  const my = (a[1] + b[1]) / 2 + off[1];
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const ah = (p: [number, number], dir: number) => {
    const s = 7, w = 2.6;
    const ux = Math.cos(ang) * dir, uy = Math.sin(ang) * dir;
    return `M${p[0]},${p[1]} L${p[0] + ux * s - uy * w},${p[1] + uy * s + ux * w} L${p[0] + ux * s + uy * w},${p[1] + uy * s - ux * w}Z`;
  };
  return (
    <g className="fade" style={{ animationDelay: "1.5s" }}>
      <path className="dim" d={`M${a[0]},${a[1]}L${b[0]},${b[1]}`} />
      <path className="arw" d={ah(a, 1)} />
      <path className="arw" d={ah(b, -1)} />
      <rect x={mx - 20} y={my - 9} width="40" height="16" fill="var(--paper)" />
      <text className="txt" x={mx} y={my + 3.5} textAnchor="middle">{label}</text>
    </g>
  );
};

export function HeroDrawing() {
  const ext = (from: V, to: V) => {
    const a = P(from), b = P(to);
    return `M${a[0]},${a[1]}L${b[0]},${b[1]}`;
  };

  const faces = {
    xFace: poly([[L, 0, 0], [L, D, 0], [L, D, T], [L, T, T], [L, T, H], [L, 0, H]]),
    baseFront: poly([[0, D, 0], [L, D, 0], [L, D, T], [0, D, T]]),
    baseTop: poly([[0, T, T], [L, T, T], [L, D, T], [0, D, T]]),
    upFront: poly([[0, T, T], [L, T, T], [L, T, H], [0, T, H]]),
    upTop: poly([[0, 0, H], [L, 0, H], [L, T, H], [0, T, H]]),
    leftEdge: poly([[0, 0, H], [0, 0, 0], [0, D, 0]], false),
  };

  const holes = [circle(55, 78, T, 9), circle(L - 55, 78, T, 9)];
  const slotPath = slot(L / 2, 98, 44, 10);

  // centre lines
  const cl = [
    ext([55 - 18, 78, T], [55 + 18, 78, T]),
    ext([55, 78 - 18, T], [55, 78 + 18, T]),
    ext([L - 55 - 18, 78, T], [L - 55 + 18, 78, T]),
    ext([L - 55, 78 - 18, T], [L - 55, 78 + 18, T]),
    ext([L / 2 - 46, T, 98], [L / 2 + 46, T, 98]),
  ];

  const dLen: [V, V] = [[0, D + 34, 0], [L, D + 34, 0]];
  const dHt: [V, V] = [[0, -30, 0], [0, -30, H]];
  const dDep: [V, V] = [[L + 30, 0, 0], [L + 30, D, 0]];

  const pa = P([55, 78, T]);
  const ps = P([L / 2 + 22 + 10, T, 98 + 6]);

  return (
    <svg className="drawing" viewBox="0 0 560 470" role="img" aria-labelledby="hd-t">
      <title id="hd-t">Isometric drawing of a formed steel bracket with dimensions</title>

      {/* faces */}
      <g>
        <path className="fill" d={faces.baseTop} />
        <path className="fill" d={faces.xFace} style={{ fill: "rgba(19,21,24,.07)" }} />
        <path className="fill" d={faces.baseFront} style={{ fill: "rgba(19,21,24,.1)" }} />
        <path className="fill" d={faces.upFront} />
      </g>
      <g>
        {Object.values(faces).map((d, i) => (
          <path key={i} className="ln draw" d={d} pathLength={1} style={{ strokeDasharray: 1, strokeDashoffset: 1, animationDelay: `${i * 0.12}s` }} />
        ))}
        {holes.map((d, i) => (
          <path key={`h${i}`} className="ln draw" d={d} pathLength={1} style={{ strokeDasharray: 1, strokeDashoffset: 1, animationDelay: `${0.9 + i * 0.1}s` }} />
        ))}
        <path className="ln draw" d={slotPath} pathLength={1} style={{ strokeDasharray: 1, strokeDashoffset: 1, animationDelay: "1.1s" }} />
      </g>

      {/* hidden: through-holes */}
      <g className="fade" style={{ animationDelay: "1.4s" }}>
        <path className="hid" d={circle(55, 78, 0, 9)} />
        <path className="hid" d={circle(L - 55, 78, 0, 9)} />
        {cl.map((d, i) => <path key={i} className="ctr" d={d} />)}
      </g>

      {/* extension lines + dimensions */}
      <g className="fade" style={{ animationDelay: "1.5s" }}>
        <path className="dim" d={ext([0, D + 6, 0], [0, D + 42, 0])} />
        <path className="dim" d={ext([L, D + 6, 0], [L, D + 42, 0])} />
        <path className="dim" d={ext([0, -6, 0], [0, -38, 0])} />
        <path className="dim" d={ext([0, -6, H], [0, -38, H])} />
        <path className="dim" d={ext([L + 6, 0, 0], [L + 38, 0, 0])} />
        <path className="dim" d={ext([L + 6, D, 0], [L + 38, D, 0])} />
      </g>
      <Dim a={P(dLen[0])} b={P(dLen[1])} label="220" off={[0, 0]} />
      <Dim a={P(dHt[0])} b={P(dHt[1])} label="150" off={[0, 0]} />
      <Dim a={P(dDep[0])} b={P(dDep[1])} label="120" off={[0, 0]} />

      {/* callouts */}
      <g className="fade" style={{ animationDelay: "1.8s" }}>
        <path className="dim" d={`M${pa[0]},${pa[1]} L${pa[0] - 70},${pa[1] - 62} L${pa[0] - 150},${pa[1] - 62}`} />
        <circle cx={pa[0]} cy={pa[1]} r="2" className="arw" />
        <text className="txt" x={pa[0] - 150} y={pa[1] - 68}>Ø18 THRU ×2</text>
        <path className="dim" d={`M${ps[0]},${ps[1]} L${ps[0] + 60},${ps[1] - 70} L${ps[0] + 130},${ps[1] - 70}`} />
        <circle cx={ps[0]} cy={ps[1]} r="2" className="arw" />
        <text className="txt" x={ps[0] + 64} y={ps[1] - 76}>SLOT 20 × 64</text>
        <text className="txt-a" x={P([L, D, T])[0] + 12} y={P([L, D, T])[1] + 18}>R10 TYP</text>
      </g>

      {/* title block */}
      <g className="fade tblock" style={{ animationDelay: "2.1s" }} transform="translate(258 372)">
        <rect width="300" height="96" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1.4" />
        <path className="dim" d="M0 32H300M0 64H300M150 32V96M220 0V32" />
        <text className="txt" x="10" y="21" style={{ fontWeight: 600, fill: "var(--ink)" }}>JP FEHR · BRACKET, MOUNTING</text>
        <text className="txt-a" x="230" y="21">REV A</text>
        <text className="txt" x="10" y="52">MATL  6 MM A36</text>
        <text className="txt" x="160" y="52">QTY  250</text>
        <text className="txt" x="10" y="84">FIN  POWDER BLK</text>
        <text className="txt" x="160" y="84">TOL  ±0.25 UNL</text>
      </g>
    </svg>
  );
}
