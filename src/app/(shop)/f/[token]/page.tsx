import { notFound } from "next/navigation";
import { PartPreview } from "@/components/PartPreview";
import { ShopFoot, ShopTop } from "@/components/shop/ShopTop";
import { uploadMode } from "@/lib/files";
import { floorByToken, photoLinks, whoQc } from "@/lib/qc";
import { DECISIONS } from "@/lib/qc-shared";
import { FloorSheet, type FloorData } from "./FloorSheet";

export const metadata = { title: "QC sheet" };

const fmt = (d: Date) => d.toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Point 4: the shop-floor QC sheet. Reached by the floor link or the QR on the job packet. No prices, no customer. */
export default async function FloorPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await floorByToken(token);
  if (!f) notFound();
  const { q, parts, files, job } = f;
  const dxfOf = new Map(files.map((x) => [x.id, x.dxf]));
  const photos = await photoLinks(q.photos.filter((p) => p.round === q.qc.round));
  const lastDecision = q.holds.find((h) => h.decision && h.decision !== "corrected");

  const data: FloorData = {
    token, ref: job.ref, shopName: f.shopName, unit: q.qc.unit, samples: q.qc.samples, round: q.qc.round, open: f.open,
    status: job.status,
    parts: parts.map((p) => ({ id: p.id, idx: p.idx, name: p.name, qty: p.quantity, spec: [p.material, p.thickness, p.finish && p.finish !== "As cut" ? p.finish : null].filter(Boolean).join(" · ") })),
    checks: q.checks.map((c) => ({ id: c.id, partId: c.partId, idx: c.idx, label: c.label, how: c.how, nominal: c.nominal, tolMinus: c.tolMinus, tolPlus: c.tolPlus, exact: c.exact, rev: c.rev })),
    cells: Object.fromEntries([...q.cells].map(([k, c]) => [k, { value: c.reading.value ?? 0, result: c.reading.result, corrected: c.history.length > 0 }])),
    holds: q.openHolds.map((h) => ({ id: h.id, problem: h.problem ?? "", reported: !!h.reportedAt, source: h.source })),
    decision: lastDecision ? { label: DECISIONS[lastDecision.decision!], note: lastDecision.decisionNote, at: fmt(lastDecision.decidedAt!) } : null,
    photos: photos.map((p, i) => ({ ...p, stage: q.photos.filter((x) => x.round === q.qc.round)[i].stage })),
    location: q.qc.location ? { text: q.qc.location, by: whoQc(q.qc.locationBy ?? ""), at: fmt(q.qc.locationAt!) } : null,
    log: q.log.slice(0, 25).map((l) => ({ id: l.id, at: fmt(l.at), who: whoQc(l.actor), message: l.message })),
    stats: q.stats,
    uploadMode: uploadMode(),
  };
  const previews = Object.fromEntries(parts.map((p) => {
    const d = p.fileId ? dxfOf.get(p.fileId) : null;
    return [p.id, d ? <PartPreview dxf={d} /> : null];
  }));

  return (
    <>
      <ShopTop who={`${f.shopName} · QC`} />
      <main className="sx__main qcf">
        <FloorSheet d={data} previews={previews} />
      </main>
      <ShopFoot />
    </>
  );
}
