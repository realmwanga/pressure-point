import "server-only";
import { Text, View } from "@react-pdf/renderer";
import type { Customer, Job, Part } from "@/db/schema";
import { whoQc, type QcFull } from "@/lib/qc";
import { DECISIONS, STAGES, fmtTol, fmtVal, letter, sampleLabels } from "@/lib/qc-shared";
import { C, Doc, Facts, Section, Table, fmtDay, fmtStamp, s } from "./kit";

const MARK = { exact: "exact", ok: "ok", out: "OUT", void: "" } as const;
const TONE = { exact: "#1d7a46", ok: "#1d7a46", out: "#b42318", void: C.ink3 } as const;

/**
 * Inspection report. The customer version shows the final readings of the current round only;
 * Pressure Point chooses whether corrections, holds and earlier rounds are included. Never names the shop.
 */
export function QcReportPdf({ job, customer, parts, q, opts, shopName, photoNames }: {
  job: Job; customer: Customer; parts: Part[]; q: QcFull; opts: { history: boolean; internal: boolean }; shopName: string | null; photoNames: string[];
}) {
  const u = q.qc.unit;
  const labels = sampleLabels(q.qc.samples);
  const { stats } = q;
  const verdict = q.openHolds.length ? "On hold: an open quality issue is being resolved" : stats.complete && stats.out === 0 ? "All measured features within tolerance" : stats.complete ? "All features measured; deviations accepted by the customer" : `In progress: ${stats.done} of ${stats.total} readings`;
  const accepted = q.holds.filter((h) => h.decision === "accept");
  const shownHolds = q.holds.filter((h) => h.decision !== "corrected" || opts.history);
  return (
    <Doc kind={opts.internal ? "Inspection report · internal" : "Inspection report"} number={job.ref} title={`Inspection report: ${job.ref}`}
      audience={opts.internal ? "Internal: not for the customer" : `For ${customer.company}`} meta={[`Printed ${fmtStamp(new Date())}`]}>
      <View style={s.sec}>
        <Facts items={[
          ["Customer", customer.company],
          ["Your PO", job.customerPo ?? ""],
          ["Parts", `${parts.length} part${parts.length === 1 ? "" : "s"} · ${parts.reduce((t, p) => t + p.quantity, 0).toLocaleString()} pcs`],
          ["Result", verdict],
          ["Sampling", `${labels.join(", ")} piece of each part`],
          ["Unit", u === "mm" ? "Millimetres" : "Inches"],
          ...(opts.internal ? [["Shop", shopName ?? ""] as [string, string], ["Round", String(q.qc.round)] as [string, string]] : []),
        ]} />
      </View>
      <Text style={[s.muted, { fontSize: 8.5 }]}>exact: on target within the gauge's resolution · ok: within tolerance · OUT: outside tolerance</Text>

      {parts.map((p) => {
        const checks = q.checks.filter((c) => c.partId === p.id).sort((a, b) => a.idx - b.idx);
        if (!checks.length) return null;
        return (
          <Section key={p.id} title={`Part ${p.idx} · ${p.name} · ${p.quantity.toLocaleString()} pcs · ${[p.material, p.thickness].filter(Boolean).join(", ")}`}>
            <Table cols={[{ h: "", w: 5, mono: true }, { h: "Feature", w: 31 }, { h: "Target", w: 16, align: "right" }, { h: "Tolerance", w: 15, align: "right" }, ...labels.map((l) => ({ h: l, w: 33 / labels.length, align: "right" as const }))]}
              rows={checks.map((c, i) => [
                letter(i), c.label, `${fmtVal(c.nominal, u)}`, fmtTol(c, u),
                ...labels.map((_, si) => {
                  const r = q.cells.get(`${c.id}:${si + 1}`)?.reading;
                  return r ? <Text style={{ textAlign: "right", fontFamily: "Mono", color: TONE[r.result] }}>{fmtVal(r.value ?? 0, u)} {MARK[r.result]}</Text> : <Text style={{ textAlign: "right", color: C.ink3 }}>—</Text>;
                }),
              ])} />
          </Section>
        );
      })}

      {accepted.length > 0 && (
        <Section title="Accepted deviations" wrap={false}>
          {accepted.map((h) => <Text key={h.id} style={{ marginBottom: 3 }}>·  {h.problem}. Accepted by the customer: {h.customerOk}{h.decisionNote ? `. ${h.decisionNote}` : ""}</Text>)}
        </Section>
      )}

      {opts.history && shownHolds.length > 0 && (
        <Section title="Quality holds and decisions">
          {shownHolds.map((h) => (
            <View key={h.id} style={{ marginBottom: 5 }} wrap={false}>
              <Text>{h.problem}</Text>
              <Text style={{ fontSize: 8.5, color: C.ink3 }}>Opened {fmtStamp(h.openedAt)}{opts.internal ? ` by ${whoQc(h.openedBy)}` : ""} · {h.decision ? `${DECISIONS[h.decision]} (${fmtStamp(h.decidedAt!)})` : "Open"}</Text>
            </View>
          ))}
        </Section>
      )}

      {opts.history && q.qc.round > 1 && (
        <Section title="Earlier rounds">
          <Text style={{ color: C.ink2 }}>Parts were remade or reworked {q.qc.round - 1} time{q.qc.round > 2 ? "s" : ""}. The readings above are from the final round. Earlier readings are kept in the job's QC record.</Text>
        </Section>
      )}

      {photoNames.length > 0 && (
        <Section title="Photos" wrap={false}>
          {photoNames.map((n) => <Text key={n} style={{ fontSize: 8.5 }}>{n} (at the back)</Text>)}
        </Section>
      )}

      {opts.internal && (
        <Section title="Full QC record">
          {[...q.log].reverse().map((l) => (
            <View key={l.id} style={{ flexDirection: "row", paddingVertical: 2, borderBottomWidth: 0.5, borderBottomColor: C.soft }} wrap={false}>
              <Text style={{ width: "22%", fontFamily: "Mono", fontSize: 7.5, color: C.ink3 }}>{fmtStamp(l.at)}{"\n"}{whoQc(l.actor)}</Text>
              <Text style={{ width: "78%", fontSize: 8.5 }}>{l.message}</Text>
            </View>
          ))}
        </Section>
      )}
      <Text style={[s.note, { marginTop: 16 }]}>Measured by the manufacturer on the pieces listed and reviewed by Pressure Point. Every reading, correction and decision is kept in the job's permanent QC record{opts.internal ? "" : ", available on request"}. Report date {fmtDay(new Date())}.</Text>
    </Doc>
  );
}

export const stageLabel = (k: string) => STAGES.find((x) => x.key === k)?.label ?? k;
