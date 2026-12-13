import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { fmtBytes, teamLink } from "./files";
import { baseUrl } from "./jobs";

/**
 * Read models for the three no-login pages. Each one is reached only by an
 * unguessable token, and each returns only what that audience may see:
 *   /t  customer tracking   — their own job, customer-visible events only
 *   /q  customer quote      — one quote document
 *   /s  shop job page       — parts + files, never the customer's identity
 */

export async function trackingByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const db = await getDb();
  const job = await db.query.jobs.findFirst({ where: eq(t.jobs.token, token) });
  if (!job) return null;
  const [customer, parts, files, quotes, events, rounds] = await Promise.all([
    db.query.customers.findFirst({ where: eq(t.customers.id, job.customerId) }),
    db.query.parts.findMany({ where: eq(t.parts.jobId, job.id), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, job.id) }),
    db.query.quotes.findMany({ where: and(eq(t.quotes.jobId, job.id), inArray(t.quotes.status, ["sent", "accepted"])), orderBy: desc(t.quotes.n) }),
    db.query.events.findMany({ where: and(eq(t.events.jobId, job.id), eq(t.events.customerVisible, true)), orderBy: desc(t.events.at) }),
    db.query.designs.findMany({ where: eq(t.designs.jobId, job.id), orderBy: desc(t.designs.n) }),
  ]);
  // The customer sees the latest drawing round (its price, then the drawing). Rounds the team sent back stay internal.
  const shown = rounds.filter((r) => r.status !== "redo");
  return { job, customer: customer!, parts, files, quote: quotes[0] ?? null, events, drew: job.status === "drawing" || rounds.length > 0, drawing: shown[0] ?? null };
}

export async function quoteByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const db = await getDb();
  const quote = await db.query.quotes.findFirst({ where: eq(t.quotes.token, token) });
  if (!quote) return null;
  const job = (await db.query.jobs.findFirst({ where: eq(t.jobs.id, quote.jobId) }))!;
  const [customer, parts, files, newer] = await Promise.all([
    db.query.customers.findFirst({ where: eq(t.customers.id, job.customerId) }),
    db.query.parts.findMany({ where: eq(t.parts.jobId, job.id), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, job.id) }),
    db.query.quotes.findFirst({ where: and(eq(t.quotes.jobId, job.id), eq(t.quotes.status, "sent"), sql`${t.quotes.n} > ${quote.n}`) }),
  ]);
  return { quote, job, customer: customer!, parts, files, newerToken: newer?.token ?? null };
}

export async function shopJobByToken(token: string, markViewed = true) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const db = await getDb();
  const req = await db.query.shopRequests.findFirst({ where: eq(t.shopRequests.token, token) });
  if (!req) return null;
  const job = (await db.query.jobs.findFirst({ where: eq(t.jobs.id, req.jobId) }))!;
  const [shop, parts, files] = await Promise.all([
    db.query.shops.findFirst({ where: eq(t.shops.id, req.shopId) }),
    db.query.parts.findMany({ where: eq(t.parts.jobId, job.id), orderBy: asc(t.parts.idx) }),
    db.query.files.findMany({ where: eq(t.files.jobId, job.id) }),
  ]);
  if (markViewed && req.status === "sent") await db.update(t.shopRequests).set({ status: "viewed", viewedAt: new Date() }).where(eq(t.shopRequests.id, req.id));

  // Blind: files are renamed to the job ref + part number so the customer's own naming never reaches the shop.
  const origin = await baseUrl();
  const partOf = new Map(parts.filter((p) => p.fileId).map((p) => [p.fileId!, p.idx]));
  let other = 0;
  const links = files.map((f) => {
    const idx = partOf.get(f.id);
    const name = idx ? `${job.ref}-P${idx}.${f.ext}` : `${job.ref}-ref${++other}.${f.ext}`;
    const u = new URL(teamLink(origin, f.pathname));
    u.searchParams.set("n", name);
    return { id: f.id, name, size: fmtBytes(f.size), url: u.toString() };
  });

  // Only the facts a shop needs. No customer, contact, company, address or notes.
  return {
    req,
    shop: shop!,
    job: {
      ref: job.ref, status: job.status, requiredBy: job.requiredBy, dateFlexible: job.dateFlexible,
      certifications: job.certifications, nda: job.nda, delivery: job.deliveryMethod,
    },
    parts,
    files,
    links,
  };
}
