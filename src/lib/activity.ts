import "server-only";
import { and, desc, eq, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { ActivityArea } from "@/db/schema";
import { newId } from "./ids";
import { displayName } from "./auth";

/** Record something that happened outside a job. Never throws: logging must not break the action. */
export async function logActivity(actor: string, area: ActivityArea, kind: string, message: string, link?: string | null) {
  try {
    const db = await getDb();
    await db.insert(t.activity).values({ id: newId(), actor, area, kind, message: message.slice(0, 1000), link: link ?? null });
  } catch (e) {
    console.error("[activity] could not log", e);
  }
}

/** One line of the CRM activity feed. */
export type FeedItem = {
  id: string;
  at: Date;
  area: "job" | "shop" | "team" | "settings" | "find";
  who: string;
  what: string;
  job?: string; // job ref
  link?: string; // CRM path
};

export type FeedFilter = "all" | "jobs" | "shops" | "team" | "find";
export const FEED_FILTERS: { key: FeedFilter; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "jobs", label: "Jobs" },
  { key: "shops", label: "Shops" },
  { key: "team", label: "Team & settings" },
  { key: "find", label: "FIND chats" },
];

/** "ops:mwanga@…" → "Mwanga", "shop:Kestrel" → "Kestrel (shop)". */
export function who(actor: string) {
  if (actor.startsWith("ops:")) return displayName(actor.slice(4));
  if (actor.startsWith("team:")) return displayName(actor.slice(5));
  if (actor.startsWith("shop:")) return `${actor.slice(5)} (shop)`;
  if (actor === "customer") return "Customer";
  if (actor === "designer") return "Designer";
  if (actor === "system") return "System";
  return actor.charAt(0).toUpperCase() + actor.slice(1);
}

/**
 * Merge job events, drawing messages, FIND chats and the activity table, newest first.
 * Paged by time: pass the `at` of the last item you have as `before`.
 */
export async function activityFeed(opts: { filter?: FeedFilter; q?: string; before?: Date | null; limit?: number }) {
  const { filter = "all", q = "", before = null, limit = 100 } = opts;
  const db = await getDb();
  const like = q.trim() ? `%${q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const items: FeedItem[] = [];
  const want = (k: FeedFilter) => filter === "all" || filter === k;

  if (want("jobs")) {
    const w: SQL[] = [];
    if (before) w.push(lt(t.events.at, before));
    if (like) w.push(or(ilike(t.events.message, like), ilike(t.jobs.ref, like), ilike(t.events.actor, like))!);
    const rows = await db.select({ e: t.events, ref: t.jobs.ref }).from(t.events).innerJoin(t.jobs, eq(t.jobs.id, t.events.jobId))
      .where(w.length ? and(...w) : undefined).orderBy(desc(t.events.at)).limit(limit);
    for (const { e, ref } of rows) items.push({ id: `e-${e.id}`, at: e.at, area: "job", who: who(e.actor), what: e.message, job: ref, link: `/ops/jobs/${e.jobId}` });

    const m: SQL[] = [];
    if (before) m.push(lt(t.designMessages.at, before));
    if (like) m.push(or(ilike(t.designMessages.text, like), ilike(t.jobs.ref, like))!);
    const msgs = await db.select({ d: t.designMessages, ref: t.jobs.ref }).from(t.designMessages).innerJoin(t.jobs, eq(t.jobs.id, t.designMessages.jobId))
      .where(m.length ? and(...m) : undefined).orderBy(desc(t.designMessages.at)).limit(limit);
    for (const { d, ref } of msgs) items.push({ id: `m-${d.id}`, at: d.at, area: "job", who: who(d.author), what: `Drawing message: ${d.text}`, job: ref, link: `/ops/jobs/${d.jobId}` });
  }

  const areas: ActivityArea[] = filter === "shops" ? ["shop", "outreach"] : filter === "team" ? ["team", "settings"] : filter === "all" ? ["shop", "outreach", "team", "settings"] : [];
  if (areas.length) {
    const w: SQL[] = [or(...areas.map((a) => eq(t.activity.area, a)))!];
    if (before) w.push(lt(t.activity.at, before));
    if (like) w.push(or(ilike(t.activity.message, like), ilike(t.activity.actor, like))!);
    const rows = await db.select().from(t.activity).where(and(...w)).orderBy(desc(t.activity.at)).limit(limit);
    for (const a of rows) items.push({ id: `a-${a.id}`, at: a.at, area: a.area === "outreach" ? "shop" : a.area, who: who(a.actor), what: a.message, link: a.link ?? undefined });
  }

  if (want("find")) {
    const w: SQL[] = [];
    if (before) w.push(lt(t.findChats.startedAt, before));
    if (like) w.push(or(ilike(t.findChats.userEmail, like), ilike(t.findChats.rfqRef, like), ilike(t.findChats.page, like))!);
    const rows = await db.select().from(t.findChats).where(w.length ? and(...w) : undefined).orderBy(desc(t.findChats.startedAt)).limit(limit);
    for (const c of rows) {
      const first = c.messages.find((m) => m.role === "user")?.text ?? "";
      const team = c.kind === "team";
      items.push({
        id: `f-${c.id}`, at: c.startedAt, area: "find",
        who: team ? displayName(c.userEmail ?? "team") : "Website visitor",
        what: `${team ? "Asked FIND in the CRM" : "Chatted with FIND"} (${c.turns} message${c.turns === 1 ? "" : "s"}${c.rfqRef ? `, sent RFQ ${c.rfqRef}` : ""}): ${first.slice(0, 160)}`,
        link: `/ops/find/chats?who=${team ? "team" : "customers"}&open=${c.id}#c-${c.id}`,
      });
    }
  }

  items.sort((a, b) => b.at.getTime() - a.at.getTime());
  const page = items.slice(0, limit);
  return { items: page, next: items.length > limit ? page[page.length - 1].at : null };
}

/** CSV with a header row; quotes every cell. */
export function toCsv(rows: (string | number | null | undefined)[][]) {
  return rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n") + "\r\n";
}

export const torontoTime = (d: Date) =>
  d.toLocaleString("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

/** FIND transcripts for the CRM record: customers (website) or team (CRM), searchable, newest first. */
export async function findChatRecord(opts: { who: "customers" | "team"; q?: string; offset?: number; limit?: number }) {
  const { who: kind, q = "", offset = 0, limit = 50 } = opts;
  const db = await getDb();
  const w: SQL[] = [eq(t.findChats.kind, kind === "team" ? "team" : "public")];
  const s = q.trim();
  if (s) {
    const like = `%${s.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    w.push(or(sql`${t.findChats.messages}::text ilike ${like}`, sql`coalesce(${t.findChats.draft}::text, '') ilike ${like}`,
      ilike(t.findChats.rfqRef, like), ilike(t.findChats.userEmail, like))!);
  }
  const where = and(...w);
  const rows = await db.select().from(t.findChats).where(where).orderBy(desc(t.findChats.lastAt)).limit(limit + 1).offset(offset);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(t.findChats).where(where);
  return { chats: rows.slice(0, limit), more: rows.length > limit, total: n };
}
