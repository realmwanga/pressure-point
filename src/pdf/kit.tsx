import "server-only";
import path from "node:path";
import { Document, Font, Page, Path, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement, ReactNode } from "react";
import type { DxfInfo } from "@/db/schema";
import { site } from "@/lib/site";

/**
 * Shared look for every PDF the platform exports: quote, progress report, shop job sheet / PO,
 * design brief, drawing for approval, job summary, pipeline report. Same paper, ink and type as the site.
 */

const dir = path.join(process.cwd(), "src", "pdf", "fonts");
let registered = false;
function fonts() {
  if (registered) return;
  Font.register({
    family: "Archivo",
    fonts: [400, 500, 600, 700].map((w) => ({ src: path.join(dir, `archivo-latin-${w}-normal.woff`), fontWeight: w })),
  });
  Font.register({
    family: "Mono",
    fonts: [400, 500, 600].map((w) => ({ src: path.join(dir, `ibm-plex-mono-latin-${w}-normal.woff`), fontWeight: w })),
  });
  Font.register({ family: "Lexend", fonts: [600, 700].map((w) => ({ src: path.join(dir, `lexend-latin-${w}-normal.woff`), fontWeight: w })) });
  Font.registerHyphenationCallback((w) => [w]); // never hyphenate part numbers or emails
  registered = true;
}

export const C = { navy: "#02192b", ink: "#0f1a23", ink2: "#3a4651", ink3: "#6b7680", orange: "#f17513", paper: "#f1efe9", rule: "#d9d5cb", soft: "#e6e2d8", tint: "#fbfaf7", ok: "#1d7a46", warn: "#fff7ec" };

export const s = StyleSheet.create({
  page: { fontFamily: "Archivo", fontSize: 9.5, color: C.ink, paddingTop: 40, paddingBottom: 56, paddingHorizontal: 44, lineHeight: 1.4 },
  label: { fontFamily: "Mono", fontSize: 7, letterSpacing: 0.8, textTransform: "uppercase", color: C.ink3 },
  h1: { fontSize: 22, fontWeight: 700, letterSpacing: -0.3, lineHeight: 1.1, marginTop: 4 },
  lead: { fontSize: 10.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 },
  h2: { fontSize: 11, fontWeight: 700, marginBottom: 6, paddingBottom: 4, borderBottomWidth: 1.5, borderBottomColor: C.navy },
  sec: { marginTop: 18 },
  muted: { color: C.ink3 },
  mono: { fontFamily: "Mono" },
  row: { flexDirection: "row" },
  note: { backgroundColor: C.warn, padding: 9, marginTop: 10, fontSize: 9.5, color: C.ink2 },
  pre: { fontSize: 9.5, lineHeight: 1.55 },
});

/** The brand mark, traced from the logo artwork (same paths as the site). */
const MARK = [
  "M480.1,280.16c-4.03-7.04-8.43-13.02-14.29-18.41l-79.1-79.2-46.68-46.67-124.24,124.25-.05-85.2h66.87s57.41-57.43,57.41-57.43l57.35,57.35,13.26.1c30.29,1.13,58.6,16.27,75.92,41.12l1.79,2.67c13.49,20.1,18.5,44.490,14.670,68.470-1.820,11.400-4.700,22.170-8.990,32.760C491.320,305.450,487.240,292.600,480.100,280.160ZM269.59,187.93l-40.8-.04v40.86S269.59,187.93,269.59,187.93ZM491.21,273.24c.45-17.580-4.750-34.360-14.580-48.770-14.940-21.920-39.540-35.520-66.210-36.590l67.050,67.090C482.960,260.460,486.800,266.530,491.210,273.240Z",
  "M439.67,352.37c-17.64,18.43-47.31,18.2-64.85-.15l-97.94-98.12,63.15-63.22,99.64,99.46C455.98,307.82,456.39,334.91,439.67,352.37ZM436.15,334.9c5.3-11.3,3.3-26.01-5.76-35.31l-90.31-90.32-45.05,44.85,87.84,87.61c3.59,3.69,7.1,6.83,11.88,8.82C410.69,357.17,428.82,350.52,436.15,334.9Z",
  "M280.66,438.04h-64.91s.01-122.94.01-122.94l33.54-33.45,86.35,86.39-55,.1L280.66,438.04ZM267.63,425.09v-69.98s36.78-.02,36.78-.02l-55.07-55.09-20.54,20.33v104.79S267.63,425.09,267.63,425.09Z",
];

function Brand() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Svg viewBox="212 132 290 310" width={24} height={26}>
        {MARK.map((d) => <Path key={d.slice(0, 14)} d={d} fill={C.navy} />)}
      </Svg>
      <View style={{ marginLeft: 6 }}>
        <Text style={{ fontFamily: "Lexend", fontWeight: 700, fontSize: 11.5, letterSpacing: -0.1, color: C.navy }}>
          PRESSURE<Text style={{ color: C.orange }}>POINT</Text>
        </Text>
        <Text style={{ fontFamily: "Lexend", fontWeight: 600, fontSize: 5.6, letterSpacing: 2.4, color: C.ink3, marginTop: 1 }}>PROCUREMENT</Text>
      </View>
    </View>
  );
}

/** Document shell: brand bar, title block, running footer with page numbers. */
export function Doc({ title, kind, number, meta = [], children, audience }: {
  title: string; kind: string; number?: string; meta?: string[]; children: ReactNode; audience?: string;
}) {
  return (
    <Document title={`${kind}${number ? ` ${number}` : ""}`} author={site.name} creator={site.name} producer={site.name}>
      <Page size="LETTER" style={s.page} wrap>
        <View fixed style={{ position: "absolute", top: 0, left: 0, right: 0, height: 4, backgroundColor: C.orange }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <Brand />
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.label}>{kind}</Text>
            {number && <Text style={{ fontFamily: "Mono", fontWeight: 600, fontSize: 12, marginTop: 2 }}>{number}</Text>}
            {meta.filter(Boolean).map((m) => <Text key={m} style={{ fontSize: 8.5, color: C.ink3, marginTop: 1 }}>{m}</Text>)}
          </View>
        </View>
        <View style={{ marginTop: 22 }}>
          <Text style={s.h1}>{title}</Text>
        </View>
        {children}
        <View fixed style={{ position: "absolute", bottom: 26, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 6 }}>
          <Text style={{ fontSize: 7.5, color: C.ink3 }}>{site.name} · {site.email}{audience ? ` · ${audience}` : ""}</Text>
          <Text style={{ fontSize: 7.5, color: C.ink3, fontFamily: "Mono" }} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function Section({ title, children, wrap = true }: { title: string; children: ReactNode; wrap?: boolean }) {
  return (
    <View style={s.sec} wrap={wrap}>
      <Text style={s.h2} minPresenceAhead={40}>{title}</Text>
      {children}
    </View>
  );
}

/** Label/value pairs in columns, e.g. Prepared for / Deliver to / Lead time. */
export function Facts({ items, cols = 3 }: { items: [string, ReactNode][]; cols?: number }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "");
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 4 }}>
      {shown.map(([k, v]) => (
        <View key={k} style={{ width: `${100 / cols}%`, paddingRight: 10, marginBottom: 8 }}>
          <Text style={s.label}>{k}</Text>
          {typeof v === "string" || typeof v === "number" ? <Text style={{ marginTop: 2 }}>{v}</Text> : v}
        </View>
      ))}
    </View>
  );
}

export type Col = { h: string; w: number; align?: "left" | "right"; mono?: boolean };

/** A plain ruled table. Widths are percentages. */
export function Table({ cols, rows, foot }: { cols: Col[]; rows: ReactNode[][]; foot?: [string, string, boolean?][] }) {
  return (
    <View style={{ marginTop: 2 }}>
      <View style={{ flexDirection: "row", paddingBottom: 4, borderBottomWidth: 1.5, borderBottomColor: C.navy }} fixed>
        {cols.map((c, j) => <Text key={c.h} style={[s.label, { width: `${c.w}%`, textAlign: c.align ?? "left", paddingLeft: j > 0 && c.align !== "right" ? 10 : 0 }]}>{c.h}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.75, borderBottomColor: C.soft }} wrap={false}>
          {r.map((cell, j) => (
            <View key={j} style={{ width: `${cols[j].w}%`, paddingRight: j < cols.length - 1 && cols[j].align !== "right" ? 6 : 0, paddingLeft: j > 0 && cols[j].align !== "right" ? 10 : 0 }}>
              {typeof cell === "string" || typeof cell === "number"
                ? <Text style={[{ textAlign: cols[j].align ?? "left" }, cols[j].mono ? s.mono : {}]}>{cell}</Text>
                : cell}
            </View>
          ))}
        </View>
      ))}
      {foot && (
        <View style={{ alignSelf: "flex-end", width: "46%", marginTop: 6 }} wrap={false}>
          {foot.map(([k, v, strong]) => (
            <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3, ...(strong ? { borderTopWidth: 1.5, borderTopColor: C.navy, marginTop: 3, paddingTop: 5 } : {}) }}>
              <Text style={strong ? { fontWeight: 700, fontSize: 11 } : { color: C.ink3 }}>{k}</Text>
              <Text style={strong ? { fontWeight: 700, fontSize: 11 } : {}}>{v}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Two-line cell: main text and a small grey line under it. */
export function Two({ a, b }: { a: string; b?: string | null }) {
  return (
    <View>
      <Text>{a}</Text>
      {b ? <Text style={{ fontSize: 8, color: C.ink3, marginTop: 1 }}>{b}</Text> : null}
    </View>
  );
}

const mm = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} m` : `${v < 10 ? v.toFixed(1) : Math.round(v)} mm`);
const inch = (v: number) => `${(v / 25.4).toFixed(2)} in`;

/** Scaled outline of a DXF part with overall size, like the site's part preview. */
export function PartDrawing({ dxf, label, height = 150 }: { dxf: DxfInfo; label?: string; height?: number }) {
  const w = Math.max(dxf.width, 1e-3), h = Math.max(dxf.height, 1e-3);
  const pad = Math.max(w, h) * 0.08;
  // stroke in drawing units, so it looks about 1pt whatever the part size
  const sw = (Math.max(w, h) + pad * 2) / 260;
  return (
    <View style={{ borderWidth: 0.75, borderColor: C.rule, backgroundColor: C.tint, padding: 10, marginTop: 8 }} wrap={false}>
      {label && <Text style={[s.label, { marginBottom: 6 }]}>{label}</Text>}
      <View style={{ alignItems: "center" }}>
        <Svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} style={{ height, width: Math.min(460, (height * (w + pad * 2)) / (h + pad * 2)) }}>
          <Path d={dxf.path} fill="none" stroke={C.navy} strokeWidth={sw} />
        </Svg>
      </View>
      <View style={{ flexDirection: "row", marginTop: 8, borderTopWidth: 0.75, borderTopColor: C.soft, paddingTop: 6 }}>
        <View style={{ width: "40%" }}><Text style={s.label}>Overall size</Text><Text style={{ fontWeight: 600 }}>{mm(w)} × {mm(h)}</Text><Text style={{ fontSize: 8, color: C.ink3 }}>{inch(w)} × {inch(h)}</Text></View>
        <View style={{ width: "30%" }}><Text style={s.label}>Cut length</Text><Text style={{ fontWeight: 600 }}>{mm(dxf.cutLength)}</Text></View>
        <View style={{ width: "30%" }}><Text style={s.label}>Holes and cut-outs</Text><Text style={{ fontWeight: 600 }}>{Math.max(0, dxf.pierces - 1)}</Text></View>
      </View>
      {dxf.units.startsWith("unitless") && <Text style={{ fontSize: 8, color: "#b42318", marginTop: 4 }}>The file has no units, so millimetres were assumed. Check the size.</Text>}
    </View>
  );
}

/** Pipeline progress as a row of steps. */
export function Steps({ steps, at }: { steps: { label: string; date?: string }[]; at: number }) {
  return (
    <View style={{ flexDirection: "row", marginTop: 14 }}>
      {steps.map((st, i) => (
        <View key={st.label} style={{ flex: 1, paddingRight: 4 }}>
          <View style={{ height: 4, backgroundColor: i < at ? C.navy : i === at ? C.orange : C.soft }} />
          <Text style={{ fontSize: 7.5, marginTop: 4, fontWeight: i === at ? 700 : 400, color: i <= at ? C.ink : C.ink3 }}>{st.label}</Text>
          {st.date && i <= at ? <Text style={{ fontSize: 7, color: C.ink3, fontFamily: "Mono" }}>{st.date}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export const fmtDay = (d: Date | string | null | undefined) =>
  d ? new Date(typeof d === "string" && d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "short", day: "numeric" }) : "";
export const fmtStamp = (d: Date | string) =>
  new Date(d).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export async function renderPdf(doc: ReactElement) {
  fonts();
  return new Uint8Array(await renderToBuffer(doc as Parameters<typeof renderToBuffer>[0]));
}

/** Renders a document to a PDF download. `inline` opens it in the browser's viewer instead. */
export async function pdfResponse(doc: ReactElement | Uint8Array, filename: string, inline = true) {
  const buf = doc instanceof Uint8Array ? doc : await renderPdf(doc);
  const safe = filename.replace(/[^\w.-]+/g, "-");
  return new Response(buf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
