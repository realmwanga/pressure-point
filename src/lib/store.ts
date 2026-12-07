import { mkdir, appendFile } from "node:fs/promises";
import path from "node:path";
import { capabilities } from "./capabilities";
import type { RfqInput, ShopInput } from "./schemas";

export type FileLink = { name: string; size: number; url: string };

const title = (slug: string) => capabilities.find((c) => c.slug === slug)?.title ?? slug;

const airtableOn = () => Boolean(process.env.AIRTABLE_TOKEN && process.env.AIRTABLE_BASE_ID);
export const storeMode = () => (airtableOn() ? "airtable" : "local");

async function airtableCreate(table: string, fields: Record<string, unknown>) {
  const res = await fetch(
    `https://api.airtable.com/v0/${process.env.AIRTABLE_BASE_ID}/${encodeURIComponent(table)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ records: [{ fields }], typecast: true }),
    },
  );
  if (!res.ok) throw new Error(`Airtable ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { records: { id: string }[] };
  return json.records[0]?.id;
}

async function localAppend(file: string, row: unknown) {
  const dir = path.join(process.cwd(), ".data");
  await mkdir(dir, { recursive: true });
  await appendFile(path.join(dir, file), JSON.stringify(row) + "\n");
  return file;
}

/** Airtable fetches attachments by URL, so only hand it links it can reach. */
const attachable = (links: FileLink[]) =>
  links.every((l) => !/\/\/(localhost|127\.0\.0\.1)/.test(l.url))
    ? links.map((l) => ({ url: l.url, filename: l.name }))
    : undefined;

export const partLines = (r: RfqInput) =>
  r.parts
    .map(
      (p, i) =>
        `${i + 1}. ${p.name} — qty ${p.quantity}${p.breaks ? ` (also quote: ${p.breaks})` : ""}` +
        `${p.material ? ` · ${p.material}` : ""}${p.finish ? ` · finish: ${p.finish}` : ""}`,
    )
    .join("\n");

export const toleranceLabel = {
  standard: "Standard shop tolerances",
  "per-drawing": "As noted on drawing",
  tight: "Tight / critical features",
} as const;

export async function saveRfq(ref: string, r: RfqInput, links: FileLink[]) {
  const fields = {
    RFQ: ref,
    Status: "New",
    Received: new Date().toISOString(),
    Company: r.company,
    Contact: r.name,
    Email: r.email,
    Phone: r.phone || undefined,
    Role: r.role || undefined,
    Parts: partLines(r),
    "Line items": r.parts.length,
    Processes: r.processes.map(title),
    Description: r.description || undefined,
    Tolerances: toleranceLabel[r.tolerance],
    "Tolerance notes": r.toleranceNotes || undefined,
    Certifications: r.certifications,
    "Certification notes": r.certNotes || undefined,
    "Required by": r.requiredBy || undefined,
    "Date flexible": r.dateFlexible,
    Delivery: r.delivery || undefined,
    "NDA required": r.nda === "required",
    Files: attachable(links),
    "File links": links.map((l) => `${l.name}: ${l.url}`).join("\n") || undefined,
    Referral: r.referral || undefined,
  };
  if (airtableOn()) return { mode: "airtable", id: await airtableCreate(process.env.AIRTABLE_RFQ_TABLE || "RFQs", fields) };
  return { mode: "local", id: await localAppend("rfqs.jsonl", fields) };
}

export async function saveShop(ref: string, s: ShopInput, links: FileLink[]) {
  const fields = {
    Shop: s.company,
    Ref: ref,
    Status: "Applied",
    Received: new Date().toISOString(),
    Contact: s.contactName,
    Email: s.email,
    Phone: s.phone,
    Website: s.website ? (s.website.startsWith("http") ? s.website : `https://${s.website}`) : undefined,
    City: s.city,
    Employees: s.employees || undefined,
    Processes: s.processes.map(title),
    Equipment: s.equipment,
    Materials: s.materials,
    "Max part size": s.envelope || undefined,
    Certifications: s.certifications,
    "Certification notes": s.certNotes || undefined,
    Volumes: s.volumes,
    "Open capacity": s.capacity || undefined,
    "Lead time": s.leadTime || undefined,
    Notes: s.notes || undefined,
    Files: attachable(links),
    "File links": links.map((l) => `${l.name}: ${l.url}`).join("\n") || undefined,
  };
  if (airtableOn()) return { mode: "airtable", id: await airtableCreate(process.env.AIRTABLE_SHOPS_TABLE || "Shops", fields) };
  return { mode: "local", id: await localAppend("shops.jsonl", fields) };
}
