#!/usr/bin/env node
/**
 * Creates the "RFQs" and "Shops" tables (and their fields) in an Airtable base.
 *
 *   AIRTABLE_TOKEN=pat... AIRTABLE_BASE_ID=app... npm run setup:airtable
 *
 * Token scopes needed: schema.bases:read, schema.bases:write (plus data.records:read/write for the site itself).
 * Safe to re-run: existing tables and fields are left alone; only missing ones are added.
 */
const token = process.env.AIRTABLE_TOKEN;
const base = process.env.AIRTABLE_BASE_ID;
if (!token || !base) {
  console.error("Set AIRTABLE_TOKEN and AIRTABLE_BASE_ID first.");
  process.exit(1);
}
const api = async (path, init = {}) => {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(body)}`);
  return body;
};

const text = (name) => ({ name, type: "singleLineText" });
const long = (name) => ({ name, type: "multilineText" });
const select = (name, choices) => ({ name, type: "singleSelect", options: { choices: choices.map((c) => ({ name: c })) } });
const multi = (name, choices = []) => ({ name, type: "multipleSelects", options: { choices: choices.map((c) => ({ name: c })) } });
const check = (name) => ({ name, type: "checkbox", options: { icon: "check", color: "greenBright" } });
const when = (name) => ({ name, type: "dateTime", options: { timeZone: "America/Toronto", dateFormat: { name: "iso" }, timeFormat: { name: "24hour" } } });
const date = (name) => ({ name, type: "date", options: { dateFormat: { name: "iso" } } });
const money = (name) => ({ name, type: "currency", options: { precision: 2, symbol: "$" } });
const num = (name) => ({ name, type: "number", options: { precision: 0 } });
const files = (name) => ({ name, type: "multipleAttachments" });

const processes = ["CNC Machining", "Laser Cutting", "Forming & Bending", "Welding", "Fabrication & Assembly", "Painting & Finishing", "Wood Products", "Equipment Design & Build"];

const tables = [
  {
    name: process.env.AIRTABLE_RFQ_TABLE || "RFQs",
    description: "Requests for quote from the website. One row per RFQ.",
    fields: [
      text("RFQ"),
      select("Status", ["New", "Reviewing", "Out to shops", "Quoted", "Won", "Lost", "No bid"]),
      when("Received"),
      text("Company"),
      text("Contact"),
      { name: "Email", type: "email" },
      { name: "Phone", type: "phoneNumber" },
      text("Role"),
      long("Parts"),
      num("Line items"),
      multi("Processes", processes),
      long("Description"),
      select("Tolerances", ["Standard shop tolerances", "As noted on drawing", "Tight / critical features"]),
      long("Tolerance notes"),
      multi("Certifications"),
      long("Certification notes"),
      date("Required by"),
      check("Date flexible"),
      text("Delivery"),
      check("NDA required"),
      files("Files"),
      long("File links"),
      text("Referral"),
      // internal working fields, filled in by the team
      text("Assigned shop(s)"),
      money("Shop cost"),
      money("Quote price"),
      date("Quote sent"),
      text("Customer PO"),
      long("Internal notes"),
    ],
  },
  {
    name: process.env.AIRTABLE_SHOPS_TABLE || "Shops",
    description: "Shop partner applications and the vetted shop list.",
    fields: [
      text("Shop"),
      text("Ref"),
      select("Status", ["Applied", "Contacted", "Visited", "Approved", "Inactive"]),
      when("Received"),
      text("Contact"),
      { name: "Email", type: "email" },
      { name: "Phone", type: "phoneNumber" },
      { name: "Website", type: "url" },
      text("City"),
      select("Employees", ["1–5", "6–20", "21–50", "51–100", "100+"]),
      multi("Processes", processes),
      long("Equipment"),
      multi("Materials"),
      text("Max part size"),
      multi("Certifications"),
      long("Certification notes"),
      multi("Volumes"),
      select("Open capacity", ["Under 20 hrs / week", "20–80 hrs / week", "80+ hrs / week", "Varies month to month"]),
      text("Lead time"),
      long("Notes"),
      files("Files"),
      long("File links"),
      // internal
      select("Rating", ["A", "B", "C"]),
      long("Internal notes"),
    ],
  },
];

const { tables: existing } = await api("/tables");
for (const t of tables) {
  let table = existing.find((e) => e.name === t.name);
  if (!table) {
    table = await api("/tables", {
      method: "POST",
      body: JSON.stringify({ name: t.name, description: t.description, fields: [t.fields[0]] }),
    });
    console.log(`+ table ${t.name}`);
  } else {
    console.log(`= table ${t.name} exists`);
  }
  const have = new Set(table.fields.map((f) => f.name));
  for (const f of t.fields) {
    if (have.has(f.name)) continue;
    try {
      await api(`/tables/${table.id}/fields`, { method: "POST", body: JSON.stringify(f) });
      console.log(`  + ${f.name} (${f.type})`);
    } catch (e) {
      console.warn(`  ! ${f.name}: ${e.message}  -> add it by hand as ${f.type}`);
    }
  }
}
console.log("\nDone. Tip: add a 'Margin' formula field in RFQs: {Quote price} - {Shop cost}");
