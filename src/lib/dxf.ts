/**
 * DXF geometry analysis for laser-cut parts. Runs in the browser (live preview on the RFQ form)
 * and on the server (trusted numbers stored with the job).
 *
 * Produces: overall size, total cut length, pierce count (number of separate contours),
 * and a compact SVG path for previews.
 */
import DxfParser from "dxf-parser";
import type { DxfInfo } from "@/db/schema";

type Pt = { x: number; y: number };
type Chain = { pts: Pt[]; length: number; closed: boolean };
type Xf = { a: number; b: number; c: number; d: number; tx: number; ty: number };

// $INSUNITS -> millimetres
const UNIT: Record<number, [string, number]> = {
  0: ["unitless (assumed mm)", 1],
  1: ["in", 25.4],
  2: ["ft", 304.8],
  4: ["mm", 1],
  5: ["cm", 10],
  6: ["m", 1000],
};

const ID: Xf = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
const ap = (m: Xf, p: Pt): Pt => ({ x: m.a * p.x + m.c * p.y + m.tx, y: m.b * p.x + m.d * p.y + m.ty });
const mul = (m: Xf, n: Xf): Xf => ({
  a: m.a * n.a + m.c * n.b,
  b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d,
  d: m.b * n.c + m.d * n.d,
  tx: m.a * n.tx + m.c * n.ty + m.tx,
  ty: m.b * n.tx + m.d * n.ty + m.ty,
});
const scaleOf = (m: Xf) => Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
const dist = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);

function arcPts(c: Pt, r: number, a0: number, a1: number): Pt[] {
  let sweep = a1 - a0;
  while (sweep <= 0) sweep += Math.PI * 2;
  const n = Math.max(8, Math.ceil(sweep / (Math.PI / 36)));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (sweep * i) / n;
    out.push({ x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) });
  }
  return out;
}

function bulgePts(p: Pt, q: Pt, bulge: number): Pt[] {
  const chord = dist(p, q);
  if (!bulge || chord === 0) return [q];
  const n = { x: -(q.y - p.y) / chord, y: (q.x - p.x) / chord }; // left normal
  const off = (chord * (1 - bulge * bulge)) / (4 * bulge);
  const c = { x: (p.x + q.x) / 2 + n.x * off, y: (p.y + q.y) / 2 + n.y * off };
  const r = dist(c, p);
  const a = Math.atan2(p.y - c.y, p.x - c.x);
  const b = Math.atan2(q.y - c.y, q.x - c.x);
  const pts = bulge > 0 ? arcPts(c, r, a, b) : arcPts(c, r, b, a).reverse();
  return pts.slice(1);
}

function deBoor(k: number, x: number, t: number[], c: Pt[], p: number): Pt {
  const d = Array.from({ length: p + 1 }, (_, j) => ({ ...c[j + k - p] }));
  for (let r = 1; r <= p; r++) {
    for (let j = p; j >= r; j--) {
      const den = t[j + 1 + k - r] - t[j + k - p];
      const alpha = den === 0 ? 0 : (x - t[j + k - p]) / den;
      d[j] = { x: (1 - alpha) * d[j - 1].x + alpha * d[j].x, y: (1 - alpha) * d[j - 1].y + alpha * d[j].y };
    }
  }
  return d[p];
}

function splinePts(e: { controlPoints?: Pt[]; fitPoints?: Pt[]; knotValues?: number[]; degree?: number }): Pt[] {
  const c = e.controlPoints ?? [];
  const p = e.degree ?? 3;
  const t = e.knotValues ?? [];
  if (c.length < 2 || t.length !== c.length + p + 1) return e.fitPoints?.length ? e.fitPoints : c;
  const lo = t[p], hi = t[c.length];
  const n = Math.max(24, c.length * 8);
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n;
    let k = p;
    while (k < c.length - 1 && x >= t[k + 1]) k++;
    out.push(deBoor(k, x, t, c, p));
  }
  return out;
}

const polyLen = (pts: Pt[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ent = any;

function collect(ents: Ent[], blocks: Record<string, { entities?: Ent[]; position?: Pt }>, m: Xf, out: Chain[], depth = 0) {
  if (depth > 6) return;
  for (const e of ents ?? []) {
    switch (e.type) {
      case "LINE": {
        const [a, b] = e.vertices;
        const pts = [ap(m, a), ap(m, b)];
        out.push({ pts, length: polyLen(pts), closed: false });
        break;
      }
      case "LWPOLYLINE":
      case "POLYLINE": {
        const v: (Pt & { bulge?: number })[] = e.vertices ?? [];
        if (v.length < 2) break;
        const closed = Boolean(e.shape || e.closed);
        let raw: Pt[] = [v[0]];
        const segs = closed ? v.length : v.length - 1;
        for (let i = 0; i < segs; i++) raw = raw.concat(bulgePts(v[i], v[(i + 1) % v.length], v[i].bulge ?? 0));
        const pts = raw.map((p) => ap(m, p));
        out.push({ pts, length: polyLen(pts), closed: closed || dist(pts[0], pts[pts.length - 1]) < 1e-6 });
        break;
      }
      case "CIRCLE": {
        const pts = arcPts(e.center, e.radius, 0, Math.PI * 2).map((p) => ap(m, p));
        out.push({ pts, length: 2 * Math.PI * e.radius * scaleOf(m), closed: true });
        break;
      }
      case "ARC": {
        const pts = arcPts(e.center, e.radius, e.startAngle, e.endAngle).map((p) => ap(m, p));
        out.push({ pts, length: polyLen(pts), closed: false });
        break;
      }
      case "ELLIPSE": {
        const c = e.center, mj = e.majorAxisEndPoint;
        const R = Math.hypot(mj.x, mj.y), rot = Math.atan2(mj.y, mj.x), r2 = R * e.axisRatio;
        let a0 = e.startAngle ?? 0, a1 = e.endAngle ?? Math.PI * 2;
        if (a1 <= a0) a1 += Math.PI * 2;
        const n = Math.max(24, Math.ceil((a1 - a0) / (Math.PI / 36)));
        const pts: Pt[] = [];
        for (let i = 0; i <= n; i++) {
          const t = a0 + ((a1 - a0) * i) / n;
          const x = R * Math.cos(t), y = r2 * Math.sin(t);
          pts.push(ap(m, { x: c.x + x * Math.cos(rot) - y * Math.sin(rot), y: c.y + x * Math.sin(rot) + y * Math.cos(rot) }));
        }
        out.push({ pts, length: polyLen(pts), closed: Math.abs(a1 - a0 - Math.PI * 2) < 1e-6 });
        break;
      }
      case "SPLINE": {
        const pts = splinePts(e).map((p) => ap(m, p));
        if (pts.length > 1) out.push({ pts, length: polyLen(pts), closed: Boolean(e.closed) || dist(pts[0], pts[pts.length - 1]) < 1e-6 });
        break;
      }
      case "INSERT": {
        const b = blocks[e.name];
        if (!b) break;
        const sx = e.xScale ?? 1, sy = e.yScale ?? 1, rot = ((e.rotation ?? 0) * Math.PI) / 180;
        const base = b.position ?? { x: 0, y: 0 };
        const local: Xf = {
          a: Math.cos(rot) * sx, b: Math.sin(rot) * sx,
          c: -Math.sin(rot) * sy, d: Math.cos(rot) * sy,
          tx: e.position.x, ty: e.position.y,
        };
        const shift: Xf = { ...ID, tx: -base.x, ty: -base.y };
        collect(b.entities ?? [], blocks, mul(m, mul(local, shift)), out, depth + 1);
        break;
      }
    }
  }
}

/** Number of separate contours: closed shapes plus connected groups of open segments. */
function countContours(chains: Chain[], tol: number) {
  const parent = chains.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const key = (p: Pt) => `${Math.round(p.x / tol)},${Math.round(p.y / tol)}`;
  const seen = new Map<string, number>();
  chains.forEach((c, i) => {
    if (c.closed) return;
    for (const p of [c.pts[0], c.pts[c.pts.length - 1]]) {
      const k = key(p);
      const j = seen.get(k);
      if (j === undefined) seen.set(k, i);
      else parent[find(i)] = find(j);
    }
  });
  return new Set(chains.map((_, i) => find(i))).size;
}

const MAX_PATH = 160_000;

export function analyzeDxf(text: string): DxfInfo {
  const parser = new DxfParser();
  const dxf = parser.parseSync(text);
  if (!dxf) throw new Error("Could not read DXF");
  const u = Number(dxf.header?.$INSUNITS ?? 0);
  const [units, f] = UNIT[u] ?? UNIT[0];

  const chains: Chain[] = [];
  collect(dxf.entities as Ent[], (dxf.blocks ?? {}) as Record<string, { entities?: Ent[]; position?: Pt }>, { ...ID, a: f, d: f }, chains);
  if (!chains.length) throw new Error("No cut geometry found in DXF");

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of chains) for (const p of c.pts) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  const width = maxX - minX, height = maxY - minY;
  const r = (n: number) => Math.round(n * 100) / 100;

  let path = "";
  let truncated = false;
  for (const c of chains) {
    const seg = "M" + c.pts.map((p) => `${r(p.x - minX)} ${r(maxY - p.y)}`).join("L") + (c.closed ? "Z" : "");
    if (path.length + seg.length > MAX_PATH) { truncated = true; break; }
    path += seg;
  }

  return {
    units,
    width: r(width),
    height: r(height),
    cutLength: r(chains.reduce((s, c) => s + c.length, 0)),
    pierces: countContours(chains, Math.max(Math.max(width, height) * 1e-5, 0.005)),
    entities: chains.length,
    path,
    truncated,
  };
}

export const fmtMm = (mm: number) =>
  mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`;
export const fmtIn = (mm: number) => `${(mm / 25.4).toFixed(2)}″`;
