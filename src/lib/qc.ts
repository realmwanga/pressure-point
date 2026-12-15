import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { QcCheck, QcDecision, QcHold, QcPhotoStage, QcReading } from "@/db/schema";
import { fmtBytes, teamLink } from "./files";
import { newId, newToken } from "./ids";
import { baseUrl, logEvent } from "./jobs";
import { esc, layout, sendSafe, table, team } from "./mail";
import { DECISIONS, DEFAULT_SAMPLES, QC_DEFAULTS, THICKNESS_TOL, classify, fmtTol, fmtVal, letter, limits, sampleLabels, type Unit } from "./qc-shared";

/**
 * PP-QC: four-point quality control on a job.
 *   Point 1 customer       sees nothing until Pressure Point sends the inspection report
 *   Point 2 Pressure Point sets the checks, decides every hold (CRM job page)
 *   Point 3 shop office    the shop's job link /s/<token>: progress, holds, report an issue
 *   Point 4 shop floor     /f/<token> (QR on the job packet): measure, photos, where the parts are
 * Nothing in the QC record is ever edited or deleted. Corrections and revisions are new rows.
 */

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

export async function qcLog(jobId: string, actor: string, kind: string, message: string, round?: number | null) {
  const db = await getDb();
  await db.insert(t.qcLog).values({ id: newId(), jobId, actor, kind, message, round: round ?? null });
}

/** "Shop floor · Dave", "Shop office", "mwanga@…", "Pressure Point" */
export function whoQc(actor: string) {
  if (actor.startsWith("floor:")) return `Shop floor · ${actor.slice(6)}`;
  if (actor.startsWith("office:")) return `Shop office · ${actor.slice(7)}`;
  if (actor.startsWith("ops:")) return actor.slice(4).split("@")[0];
  return "Pressure Point";
}

/* ---------------- plan ---------------- */

const thicknessMm = (s: string | null) => {
  const m = (s ?? "").match(/([\d.]+)\s*mm/);
  return m ? Number(m[1]) : null;
};
const toUnit = (mm: number, unit: Unit) => (unit === "mm" ? mm : mm / 25.4);
const round = (v: number, unit: Unit) => Number(v.toFixed(QC_DEFAULTS[unit].digits));

/** Default checks for one part: overall length and width from its DXF, and the sheet thickness. */
function defaultChecks(p: { id: string; thickness: string | null }, dxf: { width: number; height: number } | null | undefined, unit: Unit) {
  const d = QC_DEFAULTS[unit];
  const out: { label: string; how: string; nominal: number; tolMinus: number; tolPlus: number; exact: number }[] = [];
  if (dxf) {
    const long = Math.max(dxf.width, dxf.height), short = Math.min(dxf.width, dxf.height);
    out.push({ label: "Overall length", how: "Longest outside edge, end to end", nominal: round(toUnit(long, unit), unit), tolMinus: d.tol, tolPlus: d.tol, exact: d.exact });
    out.push({ label: "Overall width", how: "Outside edge across the short side", nominal: round(toUnit(short, unit), unit), tolMinus: d.tol, tolPlus: d.tol, exact: d.exact });
  }
  const th = thicknessMm(p.thickness);
  if (th) {
    const n = round(toUnit(th, unit), unit);
    const tol = round(n * THICKNESS_TOL, unit);
    out.push({ label: "Thickness", how: "Away from the cut edge", nominal: n, tolMinus: tol, tolPlus: tol, exact: d.exact });
  }
  return out;
}

/** Create the job's QC plan if it has none: floor link + default checks for every part. Safe to call twice. */
export async function ensureQcPlan(jobId: string, actor: string, unit: Unit = "mm") {
  const db = await getDb();
  const have = await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) });
  if (have) return have;
  const [parts, files] = await Promise.all([
    db.query.parts.findMany({ where: eq(t.parts.jobId, jobId), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, jobId) }),
  ]);
  const dxfOf = new Map(files.map((f) => [f.id, f.dxf]));
  const row = { jobId, token: newToken(), unit, samples: DEFAULT_SAMPLES };
  const inserted = await db.insert(t.qcJobs).values(row).onConflictDoNothing().returning();
  if (!inserted.length) return (await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) }))!;
  let n = 0;
  for (const p of parts) {
    const checks = defaultChecks(p, p.fileId ? dxfOf.get(p.fileId) : null, unit);
    if (checks.length) await db.insert(t.qcChecks).values(checks.map((c, i) => ({ ...c, id: newId(), jobId, partId: p.id, idx: i, createdBy: actor })));
    n += checks.length;
  }
  await qcLog(jobId, actor, "plan", `QC plan created: ${n} check${n === 1 ? "" : "s"} on ${parts.length} part${parts.length === 1 ? "" : "s"}, ${DEFAULT_SAMPLES} pieces each (first, middle, last), in ${unit}.`, 1);
  return inserted[0];
}

const checkText = (c: Pick<QcCheck, "label" | "nominal" | "tolMinus" | "tolPlus" | "exact">, unit: Unit) => `${c.label} ${fmtVal(c.nominal, unit)} ${unit} ${fmtTol(c, unit)}`;

export type CheckInput = { label: string; how: string; nominal: number; tolMinus: number; tolPlus: number; exact: number };

export async function addCheck(jobId: string, partId: string, v: CheckInput, actor: string) {
  const db = await getDb();
  const qc = await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) });
  const part = await db.query.parts.findFirst({ where: eq(t.parts.id, partId) });
  if (!qc || !part || part.jobId !== jobId) throw new Error("Not found");
  const existing = await db.query.qcChecks.findMany({ where: and(eq(t.qcChecks.partId, partId), eq(t.qcChecks.active, true)) });
  await db.insert(t.qcChecks).values({ ...v, id: newId(), jobId, partId, idx: Math.max(-1, ...existing.map((c) => c.idx)) + 1, createdBy: actor });
  await qcLog(jobId, actor, "spec", `Check added on part ${part.idx}: ${checkText(v, qc.unit)}.`, qc.round);
}

/** Change a check. If anything was measured against it, the old one is retired and a new revision takes its place. */
export async function reviseCheck(jobId: string, checkId: string, v: CheckInput, actor: string) {
  const db = await getDb();
  const [qc, c] = await Promise.all([
    db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) }),
    db.query.qcChecks.findFirst({ where: eq(t.qcChecks.id, checkId) }),
  ]);
  if (!qc || !c || c.jobId !== jobId || !c.active) throw new Error("Not found");
  const same = c.label === v.label && (c.how ?? "") === v.how && c.nominal === v.nominal && c.tolMinus === v.tolMinus && c.tolPlus === v.tolPlus && c.exact === v.exact;
  if (same) return;
  await db.update(t.qcChecks).set({ active: false }).where(eq(t.qcChecks.id, c.id));
  await db.insert(t.qcChecks).values({ ...v, id: newId(), jobId, partId: c.partId, idx: c.idx, rev: c.rev + 1, replacesId: c.id, createdBy: actor });
  await qcLog(jobId, actor, "spec", `Spec revision ${c.rev + 1}: ${checkText(c, qc.unit)} → ${checkText(v, qc.unit)}. Readings against the old spec stay on record; the shop measures it again.`, qc.round);
}

export async function removeCheck(jobId: string, checkId: string, actor: string) {
  const db = await getDb();
  const [qc, c] = await Promise.all([
    db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) }),
    db.query.qcChecks.findFirst({ where: eq(t.qcChecks.id, checkId) }),
  ]);
  if (!qc || !c || c.jobId !== jobId || !c.active) return;
  await db.update(t.qcChecks).set({ active: false }).where(eq(t.qcChecks.id, c.id));
  await qcLog(jobId, actor, "spec", `Check removed: ${checkText(c, qc.unit)}.`, qc.round);
}

export async function setQcSettings(jobId: string, v: { samples: number; unit: Unit }, actor: string) {
  const db = await getDb();
  const qc = await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) });
  if (!qc) return;
  const samples = Math.min(10, Math.max(1, Math.round(v.samples)));
  const changes: string[] = [];
  if (samples !== qc.samples) changes.push(`pieces measured per part ${qc.samples} → ${samples}`);
  let unit = qc.unit;
  if (v.unit !== qc.unit) {
    const any = await db.query.qcReadings.findFirst({ where: eq(t.qcReadings.jobId, jobId) });
    if (any) throw new Error("Readings are already in. The unit can't change now.");
    // convert every active check
    const checks = await db.query.qcChecks.findMany({ where: and(eq(t.qcChecks.jobId, jobId), eq(t.qcChecks.active, true)) });
    const f = v.unit === "in" ? 1 / 25.4 : 25.4;
    const d = QC_DEFAULTS[v.unit];
    for (const c of checks) {
      await db.update(t.qcChecks).set({ nominal: round(c.nominal * f, v.unit), tolMinus: round(c.tolMinus * f, v.unit), tolPlus: round(c.tolPlus * f, v.unit), exact: d.exact }).where(eq(t.qcChecks.id, c.id));
    }
    unit = v.unit;
    changes.push(`unit ${qc.unit} → ${v.unit}`);
  }
  if (!changes.length) return;
  await db.update(t.qcJobs).set({ samples, unit }).where(eq(t.qcJobs.jobId, jobId));
  await qcLog(jobId, actor, "spec", `QC settings: ${changes.join(", ")}.`, qc.round);
}

/* ---------------- read model ---------------- */

export type Cell = { reading: QcReading; history: QcReading[] };

/** Everything about a job's QC. `cells` holds the current reading per check × piece in the current round. */
export async function getQc(jobId: string) {
  const db = await getDb();
  const qc = await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, jobId) });
  if (!qc) return null;
  const [allChecks, readings, holds, photos, log] = await Promise.all([
    db.query.qcChecks.findMany({ where: eq(t.qcChecks.jobId, jobId), orderBy: [asc(t.qcChecks.idx), asc(t.qcChecks.rev)] }),
    db.query.qcReadings.findMany({ where: eq(t.qcReadings.jobId, jobId), orderBy: asc(t.qcReadings.at) }),
    db.query.qcHolds.findMany({ where: eq(t.qcHolds.jobId, jobId), orderBy: desc(t.qcHolds.openedAt) }),
    db.query.qcPhotos.findMany({ where: eq(t.qcPhotos.jobId, jobId), orderBy: asc(t.qcPhotos.at) }),
    db.query.qcLog.findMany({ where: eq(t.qcLog.jobId, jobId), orderBy: desc(t.qcLog.at) }),
  ]);
  const checks = allChecks.filter((c) => c.active);
  const replaced = new Set(readings.map((r) => r.replacesId).filter(Boolean));
  const cells = new Map<string, Cell>(); // key `${checkId}:${sample}`
  for (const r of readings) {
    if (r.round !== qc.round || replaced.has(r.id) || r.result === "void") continue;
    const history: QcReading[] = [];
    let cur: QcReading | undefined = r;
    const byId = new Map(readings.map((x) => [x.id, x]));
    while (cur?.replacesId) { cur = byId.get(cur.replacesId); if (cur) history.push(cur); }
    cells.set(`${r.checkId}:${r.sample}`, { reading: r, history });
  }
  const active = new Set(checks.map((c) => c.id));
  const current = [...cells.values()].filter((c) => active.has(c.reading.checkId) && c.reading.sample <= qc.samples);
  const total = checks.length * qc.samples;
  const count = (r: string) => current.filter((c) => c.reading.result === r).length;
  const openHolds = holds.filter((h) => !h.decision);
  const corrections = readings.filter((r) => r.replacesId && r.result !== "void").length;
  return {
    qc, checks, allChecks, readings, cells, holds, openHolds, photos, log,
    stats: { total, done: current.length, exact: count("exact"), ok: count("ok"), out: count("out"), corrections, complete: total > 0 && current.length >= total },
  };
}
export type QcFull = NonNullable<Awaited<ReturnType<typeof getQc>>>;

/** Why the shop can't mark the job ready yet, or null. */
export async function qcBlocker(jobId: string, forShop: boolean) {
  const q = await getQc(jobId);
  if (!q) return null;
  if (q.openHolds.length) return "This job is on quality hold. Pressure Point has to clear it before the parts can ship.";
  if (forShop && !q.stats.complete) return `Finish the QC checks first: ${q.stats.done} of ${q.stats.total} readings are in.`;
  return null;
}

/** For the shop-floor page: the job's parts and QC, nothing about price or customer. */
export async function floorByToken(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const qc = await db.query.qcJobs.findFirst({ where: eq(t.qcJobs.token, token) });
  if (!qc) return null;
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, qc.jobId) });
  if (!job || !job.awardedRequestId) return null;
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.id, job.awardedRequestId) });
  if (!req || req.status !== "awarded") return null;
  const [shop, parts, files, full] = await Promise.all([
    db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId), columns: { name: true } }),
    db.query.parts.findMany({ where: eq(t.parts.jobId, job.id), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, job.id), columns: { id: true, dxf: true, ext: true } }),
    getQc(job.id),
  ]);
  return {
    job: { id: job.id, ref: job.ref, status: job.status, requiredBy: job.requiredBy },
    shopToken: req.token, shopName: shop?.name ?? "Shop", parts, files, q: full!,
    open: ["ordered", "in_production", "ready"].includes(job.status),
  };
}

export async function photoLinks(photos: { pathname: string; name: string; size: number }[]) {
  const origin = await baseUrl();
  return photos.map((p) => {
    const u = new URL(teamLink(origin, p.pathname));
    u.searchParams.set("i", "1");
    return { pathname: p.pathname, url: u.toString(), name: p.name, size: fmtBytes(p.size), image: /\.(jpe?g|png)$/i.test(p.name) };
  });
}

/* ---------------- shop floor: readings, problems, photos, location ---------------- */

async function floorCtx(token: string) {
  const f = await floorByToken(token);
  if (!f) throw new Error("This QC link isn't valid any more.");
  if (!f.open) throw new Error("This job is closed for QC.");
  return f;
}

const floorActor = (name: string) => `floor:${name.replace(/\s+/g, " ").trim().slice(0, 40) || "Shop floor"}`;

/** One reading for one check on one piece. A second reading for the same piece is a correction and is logged as one. */
export async function addReading(token: string, v: { checkId: string; sample: number; value: number; name: string }) {
  const f = await floorCtx(token);
  const { q, job } = f;
  const c = q.checks.find((x) => x.id === v.checkId);
  if (!c) throw new Error("This check was changed by Pressure Point. Reload the page.");
  if (!Number.isInteger(v.sample) || v.sample < 1 || v.sample > q.qc.samples) throw new Error("Bad piece number");
  if (!Number.isFinite(v.value) || v.value < 0 || v.value > 100000) throw new Error("Type the reading as a number.");
  const unit = q.qc.unit;
  const value = Number(v.value.toFixed(QC_DEFAULTS[unit].digits + 1));
  const prev = q.cells.get(`${c.id}:${v.sample}`)?.reading;
  if (prev && prev.value === value) return { result: prev.result, holdId: null };
  const result = classify(c, value);
  const actor = floorActor(v.name);
  const db = await getDb();
  const id = newId();
  await db.insert(t.qcReadings).values({ id, jobId: job.id, checkId: c.id, sample: v.sample, round: q.qc.round, value, result, replacesId: prev?.id ?? null, by: actor });

  const part = f.parts.find((p) => p.id === c.partId);
  const where = `Part ${part?.idx ?? "?"} · ${letter(c.idx)} ${c.label}, ${sampleLabels(q.qc.samples)[v.sample - 1]?.toLowerCase()} piece`;
  const mark = result === "exact" ? "✓✓ exact" : result === "ok" ? "✓ in tolerance" : `✗ OUT of tolerance (allowed ${limits(c, unit)})`;
  await qcLog(job.id, actor, prev ? "correction" : "reading",
    prev ? `${where}: corrected ${fmtVal(prev.value ?? 0, unit)} → ${fmtVal(value, unit)} ${unit}, ${mark}.` : `${where}: ${fmtVal(value, unit)} ${unit}, ${mark}.`, q.qc.round);

  // An out reading opens a hold at once. Fixing a mistyped reading closes the hold it opened, unless someone already reported it as a real problem.
  if (prev) {
    const auto = q.openHolds.find((h) => h.readingId === prev.id && h.source === "reading" && !h.reportedAt);
    if (auto && result !== "out") {
      await db.update(t.qcHolds).set({ decision: "corrected", decisionNote: `Reading corrected to ${fmtVal(value, unit)} ${unit}`, decidedBy: actor, decidedAt: new Date() }).where(eq(t.qcHolds.id, auto.id));
      await qcLog(job.id, actor, "hold_closed", `Hold lifted: the out-of-tolerance reading was a mistake and was corrected (${where}).`, q.qc.round);
    } else if (auto && result === "out") {
      await db.update(t.qcHolds).set({ readingId: id }).where(eq(t.qcHolds.id, auto.id));
      return { result, holdId: auto.id };
    }
  }
  if (result === "out") {
    const holdId = newId();
    await db.insert(t.qcHolds).values({ id: holdId, jobId: job.id, round: q.qc.round, source: "reading", readingId: id, openedBy: actor, problem: `${where}: ${fmtVal(value, unit)} ${unit}, allowed ${limits(c, unit)}` });
    await qcLog(job.id, "system", "hold", `QUALITY HOLD: ${where} is out of tolerance. The job can't be marked ready until Pressure Point decides.`, q.qc.round);
    await logEvent(job.id, actor, "qc_hold", `Quality hold: ${where} measured ${fmtVal(value, unit)} ${unit} (allowed ${limits(c, unit)}).`);
    return { result, holdId };
  }
  return { result, holdId: null };
}

async function emailTeamHold(jobId: string, ref: string, heading: string, lines: [string, string][]) {
  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    subject: `QC hold on ${ref}`,
    html: layout({ heading, intro: "The shop can't mark this job ready until you decide: remake, rework, accept as is (customer must agree) or measure again.", body: table(lines.map(([k, v]) => [k, esc(v)])), cta: { href: `${origin}/ops/jobs/${jobId}#qc`, label: "Decide in the CRM" } }),
    text: `${heading} ${origin}/ops/jobs/${jobId}#qc`,
  });
}

/** The floor confirms an out reading is real, or reports any other problem. Emails Pressure Point. */
export async function floorReport(token: string, v: { holdId?: string | null; problem: string; name: string }) {
  const f = await floorCtx(token);
  const actor = floorActor(v.name);
  const db = await getDb();
  const problem = v.problem.trim().slice(0, 1000);
  const hold = v.holdId ? f.q.openHolds.find((h) => h.id === v.holdId) : null;
  if (hold) {
    await db.update(t.qcHolds).set({ reportedAt: new Date(), problem: [hold.problem, problem].filter(Boolean).join(". Floor: ") }).where(eq(t.qcHolds.id, hold.id));
    await qcLog(f.job.id, actor, "report", `Floor confirmed the reading is really out${problem ? `: “${problem}”` : ""}. Reported to Pressure Point.`, f.q.qc.round);
    await emailTeamHold(f.job.id, f.job.ref, `${f.shopName} confirmed an out-of-tolerance part on ${f.job.ref}.`, [["What", hold.problem ?? ""], ["Floor says", problem || "—"], ["Who", actor.slice(6)]]);
    return;
  }
  if (!problem) throw new Error("Say what the problem is.");
  await db.insert(t.qcHolds).values({ id: newId(), jobId: f.job.id, round: f.q.qc.round, source: "floor", openedBy: actor, problem, reportedAt: new Date() });
  await qcLog(f.job.id, actor, "report", `Problem reported from the floor: “${problem}”. QUALITY HOLD until Pressure Point decides.`, f.q.qc.round);
  await logEvent(f.job.id, actor, "qc_hold", `Quality hold: floor reported “${problem}”.`);
  await emailTeamHold(f.job.id, f.job.ref, `${f.shopName}'s floor reported a problem on ${f.job.ref}.`, [["Problem", problem], ["Who", actor.slice(6)]]);
}

/** The shop office reports an issue (from the shop job page). */
export async function officeReport(shopToken: string, problem: string) {
  if (!TOKEN.test(shopToken)) throw new Error("Not available");
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.token, shopToken) });
  if (!req || req.status !== "awarded") throw new Error("Not available");
  const [job, shop, qc] = await Promise.all([
    db.query.jobs.findFirst({ where: eq(t.jobs.id, req.jobId) }),
    db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) }),
    db.query.qcJobs.findFirst({ where: eq(t.qcJobs.jobId, req.jobId) }),
  ]);
  if (!job || !qc) throw new Error("Not available");
  const text = problem.trim().slice(0, 1000);
  if (!text) throw new Error("Say what the issue is.");
  const actor = `office:${shop?.name ?? "Shop"}`;
  await db.insert(t.qcHolds).values({ id: newId(), jobId: job.id, round: qc.round, source: "office", openedBy: actor, problem: text, reportedAt: new Date() });
  await qcLog(job.id, actor, "report", `Issue reported by the shop office: “${text}”. QUALITY HOLD until Pressure Point decides.`, qc.round);
  await logEvent(job.id, actor, "qc_hold", `Quality hold: shop office reported “${text}”.`);
  await emailTeamHold(job.id, job.ref, `${shop?.name ?? "The shop"} reported a QC issue on ${job.ref}.`, [["Issue", text]]);
}

export async function addPhoto(token: string, v: { stage: QcPhotoStage; name: string; pathname: string; size: number; by: string }) {
  const f = await floorCtx(token);
  if (!v.pathname.startsWith(`qc/${token}/`) || v.pathname.includes("..")) throw new Error("Bad upload");
  if (!/\.(jpe?g|png|heic)$/i.test(v.name)) throw new Error("Photos only (JPG, PNG or HEIC).");
  const actor = floorActor(v.by);
  const db = await getDb();
  await db.insert(t.qcPhotos).values({ id: newId(), jobId: f.job.id, round: f.q.qc.round, stage: v.stage, name: v.name.slice(0, 200), pathname: v.pathname, size: v.size, by: actor });
  await qcLog(f.job.id, actor, "photo", `Photo added: ${v.stage === "first" ? "first part" : v.stage === "finished" ? "finished parts" : v.stage === "packed" ? "packed" : "problem"}.`, f.q.qc.round);
}

export async function setLocation(token: string, location: string, name: string) {
  const f = await floorCtx(token);
  const text = location.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text || text === f.q.qc.location) return;
  const actor = floorActor(name);
  const db = await getDb();
  await db.update(t.qcJobs).set({ location: text, locationBy: actor, locationAt: new Date() }).where(eq(t.qcJobs.jobId, f.job.id));
  await qcLog(f.job.id, actor, "location", `Parts are at: ${text}.`, f.q.qc.round);
}

/* ---------------- Pressure Point decides a hold ---------------- */

export async function decideHold(jobId: string, holdId: string, v: { decision: Exclude<QcDecision, "corrected">; note: string; customerOk: string }, actor: string) {
  const q = await getQc(jobId);
  if (!q) throw new Error("No QC on this job");
  const hold = q.openHolds.find((h) => h.id === holdId);
  if (!hold) throw new Error("That hold is already closed.");
  if (v.decision === "accept" && !v.customerOk.trim()) throw new Error("Accepting a part out of tolerance needs the customer's OK. Say who agreed, how and when.");
  const db = await getDb();
  const now = new Date();
  const note = v.note.trim().slice(0, 1000) || null;
  const customerOk = v.decision === "accept" ? v.customerOk.trim().slice(0, 300) : null;
  const newRound = v.decision === "remake" || v.decision === "rework";
  // Remake / rework start a new round, so every hold still open in this round closes with it.
  const closing: QcHold[] = newRound ? q.openHolds : [hold];
  await db.update(t.qcHolds).set({ decision: v.decision, decisionNote: note, customerOk, decidedBy: actor, decidedAt: now }).where(inArray(t.qcHolds.id, closing.map((h) => h.id)));

  if (newRound) {
    await db.update(t.qcJobs).set({ round: q.qc.round + 1 }).where(eq(t.qcJobs.jobId, jobId));
    // Only the parts with a problem are remade. Good parts keep their readings (copied into the new round),
    // unless a hold came without a reading (a general problem), then the whole job is measured again.
    const partOfReading = (rid: string | null) => q.checks.find((c) => c.id === q.readings.find((r) => r.id === rid)?.checkId)?.partId;
    const affected = closing.map((h) => partOfReading(h.readingId));
    if (affected.every(Boolean)) {
      const bad = new Set(affected as string[]);
      const keep = [...q.cells.values()].map((c) => c.reading).filter((r) => !bad.has(q.checks.find((c) => c.id === r.checkId)?.partId ?? ""));
      if (keep.length) {
        await db.insert(t.qcReadings).values(keep.map((r) => ({ id: newId(), jobId, checkId: r.checkId, sample: r.sample, round: q.qc.round + 1, value: r.value, result: r.result, by: r.by })));
        const parts = await db.query.parts.findMany({ where: inArray(t.parts.id, [...new Set(keep.map((r) => q.checks.find((c) => c.id === r.checkId)!.partId))]) });
        await qcLog(jobId, "system", "carry", `Part${parts.length > 1 ? "s" : ""} ${parts.map((p) => p.idx).sort().join(", ")} passed, so ${parts.length > 1 ? "their" : "its"} readings carry over to round ${q.qc.round + 1}. Only the part${bad.size > 1 ? "s" : ""} with the problem ${bad.size > 1 ? "are" : "is"} measured again.`, q.qc.round + 1);
      }
    }
  } else if (v.decision === "remeasure" && hold.readingId) {
    const r = q.readings.find((x) => x.id === hold.readingId);
    if (r) await db.insert(t.qcReadings).values({ id: newId(), jobId, checkId: r.checkId, sample: r.sample, round: r.round, value: null, result: "void", replacesId: r.id, by: actor });
  }
  const label = DECISIONS[v.decision];
  await qcLog(jobId, actor, "decision", `Decision: ${label}.${customerOk ? ` Customer OK: ${customerOk}.` : ""}${note ? ` Note: ${note}` : ""}${newRound ? ` Round ${q.qc.round + 1} starts: the shop measures the new parts; round ${q.qc.round} stays on record.` : ""}`, q.qc.round);
  await logEvent(jobId, actor, "qc_decision", `QC decision: ${label}${customerOk ? ` (customer OK: ${customerOk})` : ""}.`);

  // Tell the shop.
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.id, jobId) });
  const req = job?.awardedRequestId ? await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.id, job.awardedRequestId) }) : null;
  const shop = req ? await db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) }) : null;
  if (job && req && shop) {
    const origin = await baseUrl();
    const what = {
      remake: "Please make these parts again and make them right. This remake is at the shop's cost. Measure the new parts on the QC sheet.",
      rework: "Please rework the parts, then measure them again on the QC sheet.",
      accept: "The customer accepted the parts as they are. You can carry on.",
      remeasure: "Please measure that piece again on the QC sheet.",
    }[v.decision];
    await sendSafe({
      to: [shop.email],
      subject: `QC decision on ${job.ref}: ${label.split(":")[0]}`,
      html: layout({ heading: `${esc(job.ref)}: ${esc(label)}`, intro: esc(what), body: note ? `<p>${esc(note)}</p>` : undefined, cta: { href: `${origin}/f/${q.qc.token}`, label: "Open the QC sheet" } }),
      text: `${job.ref}: ${label}. ${what} ${origin}/f/${q.qc.token}`,
    });
  }
}

/** Plain-text summary for back-office FIND. */
export async function qcSummary(jobId: string) {
  const q = await getQc(jobId);
  if (!q) return null;
  return {
    round: q.qc.round,
    readings: `${q.stats.done} of ${q.stats.total} in (${q.stats.exact} exact, ${q.stats.ok} in tolerance, ${q.stats.out} out, ${q.stats.corrections} corrections)`,
    openHolds: q.openHolds.map((h) => h.problem),
    partsLocation: q.qc.location ? `${q.qc.location} (set by ${whoQc(q.qc.locationBy ?? "")}, ${q.qc.locationAt?.toISOString().slice(0, 16).replace("T", " ")} UTC)` : "not recorded yet",
    recent: q.log.slice(0, 8).map((l) => `${l.at.toISOString().slice(0, 16).replace("T", " ")} ${whoQc(l.actor)}: ${l.message}`),
  };
}
