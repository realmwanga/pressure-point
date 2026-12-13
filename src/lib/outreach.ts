import "server-only";
import { promises as dns } from "node:dns";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Prospect, ProspectKind } from "@/db/schema";
import { newId, newToken } from "./ids";
import { site } from "./site";

/**
 * Cold outreach to laser shops (supply) and businesses that buy laser-cut parts (demand)
 * in Ontario and Manitoba.
 *
 *   find     Claude searches the web for one segment in one area and returns businesses with the
 *            address each one publishes on its own website.
 *   check    Our server opens that page itself and keeps the business only if the address is really
 *            there, the page doesn't refuse unsolicited email, and the domain takes mail.
 *   review   A person reads every email and approves or skips it. Nothing is sent before that.
 *   send     Approved emails go out from a normal mailbox (SMTP, not Resend), a few per weekday,
 *            in business hours, with our address and a working unsubscribe link (CASL).
 */

/* ---------------- settings ---------------- */

export type OutreachSettings = {
  senderName: string;
  senderTitle: string;
  mailingAddress: string; // CASL: every message must carry a valid mailing address
  dailyCap: number;
  autoFind: boolean; // the morning job finds new businesses to review
  autoSend: boolean; // the weekday job sends approved emails
  shopSubject: string;
  shopBody: string;
  buyerSubject: string;
  buyerBody: string;
  cursor: number; // where the morning job is in the list of searches
};

export const HARD_CAP = 25;

export const DEFAULT_OUTREACH: OutreachSettings = {
  senderName: "Jake Fehr",
  senderTitle: "",
  mailingAddress: "",
  dailyCap: 5,
  autoFind: false,
  autoSend: false,
  shopSubject: "Laser work for {company}",
  shopBody: `{hello}

{hook}

I'm {sender} with Pressure Point Procurement. We find businesses across Canada that need parts laser-cut, and send the jobs to shops in Southern Ontario and Manitoba. You price each job, we deal with the customer and delivery, and you're paid within 7 days. It's free to join and you can say no to any job.

If you have open time on your laser, here's how it works (3 minutes to sign up): {partners_link}

Worth a look?`,
  buyerSubject: "Laser-cut parts for {company}",
  buyerBody: `{hello}

{hook}

I'm {sender} with Pressure Point Procurement. We get flat steel, stainless and aluminum parts laser-cut by vetted shops in Ontario and Manitoba. Send us the file and you get one firm price within 3 business days, then one contact and one invoice through to delivery.

If you have parts coming up, you can send them here: {quote_link}

Would that be useful for {company}?`,
  cursor: 0,
};

export async function getOutreachSettings(): Promise<OutreachSettings> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(t.settings.key, "outreach") });
  return { ...DEFAULT_OUTREACH, ...((row?.value as Partial<OutreachSettings>) ?? {}) };
}

export async function saveOutreachSettings(v: Partial<OutreachSettings>) {
  const next = { ...(await getOutreachSettings()), ...v };
  next.dailyCap = Math.max(0, Math.min(HARD_CAP, Math.round(Number(next.dailyCap) || 0)));
  const db = await getDb();
  await db.insert(t.settings).values({ key: "outreach", value: next }).onConflictDoUpdate({ target: t.settings.key, set: { value: next } });
  return next;
}

/* ---------------- who we look for ---------------- */

export type Area = { city: string; province: "ON" | "MB" };
const ON = (city: string): Area => ({ city, province: "ON" });
const MB = (city: string): Area => ({ city, province: "MB" });

export const AREAS: Area[] = [
  MB("Winnipeg"), ON("Kitchener-Waterloo"), ON("Hamilton"), MB("Steinbach"), ON("London"), ON("Guelph"),
  ON("Cambridge"), MB("Brandon"), ON("Mississauga"), ON("Brampton"), MB("Winkler and Morden"), ON("Vaughan"),
  ON("Burlington and Oakville"), ON("St. Catharines and Niagara"), MB("Portage la Prairie"), ON("Windsor"),
  ON("Barrie"), ON("Brantford"), ON("Woodstock"), ON("Oshawa and Durham Region"), ON("Toronto"), ON("Stratford"),
];

export const SEGMENTS: Record<ProspectKind, { key: string; label: string; brief: string }[]> = {
  shop: [
    { key: "laser shop", label: "Laser cutting shops", brief: "job shops and metal fabricators that run their own CNC laser (fibre or CO2) and cut sheet or plate for other businesses" },
  ],
  buyer: [
    { key: "sign company", label: "Sign and display makers", brief: "sign shops and display/exhibit makers that use metal letters, sign faces, brackets or panels" },
    { key: "trailer / truck body", label: "Trailer and truck body builders", brief: "trailer, truck body, deck and upfit manufacturers that use cut steel or aluminum plate parts" },
    { key: "ag equipment", label: "Farm equipment makers", brief: "agricultural equipment and attachment manufacturers (small and mid-size) that use cut steel parts" },
    { key: "machine builder", label: "Machine builders and automation", brief: "custom machine builders, automation integrators and conveyor makers that need guards, brackets and plates" },
    { key: "product company", label: "Product companies", brief: "small product companies making metal goods (furniture, fixtures, outdoor products, fire pits, racks, accessories) without their own laser" },
    { key: "architectural metal", label: "Railings and architectural metal", brief: "railing, stair, gate and architectural metal companies that buy cut panels and plates rather than cutting in-house" },
  ],
};

export type Target = { kind: ProspectKind; segment: string; brief: string; area: Area };

/** The search the morning job runs next: shops and buyers alternate, then areas and buyer segments turn over. */
export function targetAt(cursor: number): Target {
  const kind: ProspectKind = cursor % 2 === 0 ? "shop" : "buyer";
  const step = Math.floor(cursor / 2);
  const area = AREAS[step % AREAS.length];
  const segs = SEGMENTS[kind];
  const seg = segs[Math.floor(step / AREAS.length + step) % segs.length];
  return { kind, segment: seg.key, brief: seg.brief, area };
}

export function makeTarget(kind: ProspectKind, segment: string, areaIdx: number): Target {
  const seg = SEGMENTS[kind].find((s) => s.key === segment) ?? SEGMENTS[kind][0];
  return { kind, segment: seg.key, brief: seg.brief, area: AREAS[areaIdx] ?? AREAS[0] };
}

/* ---------------- addresses ---------------- */

const FREE_MAIL = new Set([
  "gmail.com", "hotmail.com", "outlook.com", "live.com", "yahoo.com", "yahoo.ca", "icloud.com", "me.com", "msn.com",
  "shaw.ca", "telus.net", "rogers.com", "bell.net", "sympatico.ca", "mts.net", "cogeco.ca", "aol.com", "protonmail.com",
]);
export const isFreeMail = (domain: string) => FREE_MAIL.has(domain);

export const hostOf = (url: string | null | undefined) => {
  if (!url) return null;
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
};
const emailDomain = (e: string) => e.split("@")[1]?.toLowerCase() ?? "";
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

/** Company key: the website's domain, or the address's domain when it isn't Gmail-style. */
export function companyDomain(website: string | null | undefined, email: string) {
  const d = emailDomain(email);
  return hostOf(website) ?? (isFreeMail(d) ? null : d);
}

/** Everything we must not contact: addresses and company domains already known, signed up or opted out. */
async function knownContacts() {
  const db = await getDb();
  const [ps, sup, shops, customers] = await Promise.all([
    db.select({ email: t.prospects.email, domain: t.prospects.domain }).from(t.prospects),
    db.select({ value: t.outreachSuppress.value }).from(t.outreachSuppress),
    db.select({ email: t.shops.email, website: t.shops.website }).from(t.shops),
    db.select({ email: t.customers.email }).from(t.customers),
  ]);
  const emails = new Set<string>(), domains = new Set<string>();
  const addDomain = (d: string | null | undefined) => d && !isFreeMail(d) && domains.add(d);
  for (const p of ps) { emails.add(p.email); addDomain(p.domain); }
  for (const s of sup) (s.value.startsWith("@") ? domains.add(s.value.slice(1)) : emails.add(s.value));
  for (const s of shops) { emails.add(s.email.toLowerCase()); addDomain(emailDomain(s.email)); addDomain(hostOf(s.website)); }
  for (const c of customers) { emails.add(c.email.toLowerCase()); addDomain(emailDomain(c.email)); }
  return { emails, domains };
}

export async function isSuppressed(email: string) {
  const db = await getDb();
  const e = email.toLowerCase();
  const rows = await db.select().from(t.outreachSuppress).where(inArray(t.outreachSuppress.value, [e, `@${emailDomain(e)}`]));
  return rows.length > 0;
}

export async function suppress(email: string, reason: string, wholeDomain = false) {
  const db = await getDb();
  const e = email.toLowerCase();
  const values = [{ value: e, reason }];
  const d = emailDomain(e);
  if (wholeDomain && d && !isFreeMail(d)) values.push({ value: `@${d}`, reason });
  await db.insert(t.outreachSuppress).values(values).onConflictDoNothing();
}

/* ---------------- check the page ourselves ---------------- */

const REFUSAL = /(no|not accept|do not send|don't send|without consent)[^.]{0,40}(unsolicited|solicitation|marketing e-?mails?|commercial e-?mails?)|unsolicited (e-?mails?|messages?|commercial|solicitations?) (are|is|will) not|we do not accept (solicitations?|unsolicited)/i;

const decodeEntities = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&commat;/gi, "@").replace(/&period;/gi, ".").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");

/** Cloudflare's "email protection" hides addresses as data-cfemail="<hex>"; decode them so we can see them. */
function cloudflareEmails(html: string) {
  const out: string[] = [];
  for (const m of html.matchAll(/data-cfemail="([0-9a-f]+)"|\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/gi)) {
    const hex = m[1] ?? m[2];
    const key = parseInt(hex.slice(0, 2), 16);
    let s = "";
    for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    out.push(s);
  }
  return out;
}

const htmlToText = (html: string) =>
  decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<a[^>]+href="mailto:([^"?]+)[^"]*"[^>]*>/gi, " $1 ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");

export type PageCheck = { ok: true; evidence: string } | { ok: false; reason: string };

/** Open the page where the address is said to be published and confirm it with our own eyes. */
export async function checkPublished(url: string, email: string): Promise<PageCheck> {
  let html: string;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
      headers: { "user-agent": `Mozilla/5.0 (compatible; PressurePointCheck/1.0; +${site.url})`, accept: "text/html,*/*" },
    });
    if (!res.ok) return { ok: false, reason: `page answered ${res.status}` };
    html = (await res.text()).slice(0, 3_000_000);
  } catch (e) {
    return { ok: false, reason: `page did not load (${e instanceof Error ? e.name : "error"})` };
  }
  const e = email.toLowerCase();
  const text = htmlToText(html);
  const lower = text.toLowerCase();
  const hidden = cloudflareEmails(html).map((x) => x.toLowerCase());
  const at = lower.indexOf(e);
  if (at < 0 && !hidden.includes(e) && !decodeEntities(html).toLowerCase().includes(e)) return { ok: false, reason: "address is not on the page" };
  const refusal = text.match(REFUSAL);
  if (refusal) return { ok: false, reason: `page refuses unsolicited email ("${refusal[0].slice(0, 80)}")` };
  const evidence = at >= 0 ? text.slice(Math.max(0, at - 140), at + e.length + 100).replace(/(\S+@\S+) \1/gi, "$1").trim() : `${e} (shown through the site's email protection)`;
  return { ok: true, evidence };
}

async function takesMail(domain: string) {
  try {
    const mx = await dns.resolveMx(domain);
    return mx.length > 0;
  } catch {
    return false;
  }
}

/* ---------------- write the email ---------------- */

export function hello(name: string | null | undefined) {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first && /^[A-Za-zÀ-ÿ'-]{2,}$/.test(first) ? `Hi ${first},` : "Hi there,";
}

export function draftFor(p: Pick<Prospect, "kind" | "company" | "city" | "contactName" | "hook">, s: OutreachSettings) {
  const vars: Record<string, string> = {
    hello: hello(p.contactName),
    hook: (p.hook ?? "").trim(),
    company: p.company,
    city: p.city ?? "",
    sender: s.senderName.split(" ")[0] || s.senderName,
    partners_link: `${site.url}/partners`,
    quote_link: `${site.url}/rfq`,
  };
  const fill = (tpl: string) =>
    tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)).replace(/\n{3,}/g, "\n\n").trim();
  const shop = p.kind === "shop";
  return { subject: fill(shop ? s.shopSubject : s.buyerSubject), body: fill(shop ? s.shopBody : s.buyerBody) };
}

/** The part of every email nobody can edit away: who we are, where we are, why they got it, how to stop it. */
export function footer(p: Pick<Prospect, "token" | "sourceUrl" | "company">, s: OutreachSettings) {
  const sign = [s.senderName, s.senderTitle ? `${s.senderTitle}, ${site.name}` : site.name, site.url.replace(/^https?:\/\//, "")].join("\n");
  const legal = [
    `${site.name} · ${s.mailingAddress || "[mailing address missing]"}`,
    `We wrote because ${p.company} lists this address on its website (${hostOf(p.sourceUrl) ?? p.sourceUrl}).`,
    `No more emails from us: ${unsubscribeUrl(p.token)} or reply "stop".`,
  ].join("\n");
  return { sign, legal };
}

export const unsubscribeUrl = (token: string) => `${site.url}/u/${token}`;

/* ---------------- find (Claude + web search) ---------------- */

export type FoundRow = { company: string; email: string; why: string; reason?: string };
export type FindResult = { target: Target; added: FoundRow[]; rejected: FoundRow[]; error?: string; cost?: string };

export async function findProspects(target: Target, want = 8, by = "system"): Promise<FindResult> {
  if (!process.env.ANTHROPIC_API_KEY) return { target, added: [], rejected: [], error: "ANTHROPIC_API_KEY is not set" };
  const { searchBusinesses } = await import("./outreach-search");
  const known = await knownContacts();
  const exclude = [...known.domains].slice(-400);
  let found;
  try {
    found = await searchBusinesses(target, want, exclude);
  } catch (e) {
    console.error("[outreach] search failed", e);
    return { target, added: [], rejected: [], error: e instanceof Error ? e.message : "search failed" };
  }

  const db = await getDb();
  const added: FoundRow[] = [], rejected: FoundRow[] = [];
  const seen = new Set<string>();
  await Promise.all(
    found.businesses.map(async (b) => {
      const email = b.email.trim().toLowerCase().replace(/^mailto:/, "");
      const row = { company: b.company, email, why: b.why };
      const domain = companyDomain(b.website, email);
      const reject = (reason: string) => rejected.push({ ...row, reason });
      if (!EMAIL_RE.test(email)) return reject("not an email address");
      if (known.emails.has(email) || seen.has(email)) return reject("already known");
      if (domain && (known.domains.has(domain) || seen.has(domain))) return reject("company already known");
      if (!/^https?:\/\//i.test(b.sourceUrl)) return reject("no page to check");
      seen.add(email);
      if (domain) seen.add(domain);
      const [page, mx] = await Promise.all([checkPublished(b.sourceUrl, email), takesMail(emailDomain(email))]);
      if (!page.ok) return reject(page.reason);
      if (!mx) return reject("that domain doesn't receive email");
      try {
        await db.insert(t.prospects).values({
          id: newId(), kind: target.kind, segment: target.segment, company: b.company.slice(0, 200),
          website: b.website || null, domain, city: b.city || target.area.city, province: target.area.province,
          email, contactName: b.contactName || null, contactRole: b.contactRole || null, phone: b.phone?.trim().slice(0, 40) || null, why: b.why.slice(0, 400),
          sourceUrl: b.sourceUrl, evidence: page.evidence.slice(0, 600), checkedAt: new Date(),
          search: `${target.segment} · ${target.area.city}, ${target.area.province} (${by})`,
          hook: b.hook.slice(0, 300), token: newToken(),
        });
        added.push(row);
      } catch {
        reject("already known");
      }
    }),
  );
  return { target, added, rejected, cost: found.cost };
}

/* ---------------- send ---------------- */

export const smtpReady = () => Boolean(process.env.OUTREACH_SMTP_URL && process.env.OUTREACH_FROM);
/** Real prospects are only emailed from the live site, never from a preview or a laptop. */
export const isLive = () => process.env.VERCEL_ENV === "production";

const TZ: Record<string, string> = { ON: "America/Toronto", MB: "America/Winnipeg" };

/** Weekday, 9:00 to 16:30 where they are, and not over the Christmas shutdown. */
export function inBusinessHours(province: string | null, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ[province ?? "ON"] ?? TZ.ON, weekday: "short", hour: "numeric", minute: "numeric", month: "numeric", day: "numeric", hourCycle: "h23" })
      .formatToParts(now).map((x) => [x.type, x.value]),
  );
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const m = Number(parts.month), d = Number(parts.day);
  const holiday = (m === 12 && d >= 24) || (m === 1 && d <= 2);
  return !["Sat", "Sun"].includes(parts.weekday) && mins >= 9 * 60 && mins <= 16 * 60 + 30 && !holiday;
}

export async function sentToday() {
  const db = await getDb();
  const start = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" }));
  const offset = Date.now() - start.getTime();
  const midnight = new Date(new Date(start).setHours(0, 0, 0, 0) + offset);
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(t.prospects).where(gte(t.prospects.sentAt, midnight));
  return r.n;
}

export function renderEmail(p: Prospect, s: OutreachSettings, override?: { subject: string; body: string }) {
  const d = { ...(override ?? (p.subject && p.body ? { subject: p.subject, body: p.body } : draftFor(p, s))) };
  const f = footer(p, s);
  d.body = d.body.replace(/\r\n?/g, "\n");
  const text = `${d.body}\n\n${f.sign}\n\n--\n${f.legal}\n`;
  const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const link = (v: string) => esc(v).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`);
  const para = (v: string) => v.split(/\n{2,}/).map((x) => `<p style="margin:0 0 14px">${link(x).replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1d232a;max-width:560px">${para(d.body)}${para(f.sign)}<div style="margin-top:22px;font-size:11.5px;line-height:1.5;color:#7a838c">${para(f.legal)}</div></div>`;
  return { subject: d.subject, text, html };
}

export type SendOutcome = { id: string; company: string; ok: boolean; error?: string };

async function transport() {
  const nodemailer = (await import("nodemailer")).default;
  return nodemailer.createTransport(process.env.OUTREACH_SMTP_URL!);
}

const fromHeader = (s: OutreachSettings) => `"${s.senderName.replace(/"/g, "")} | ${site.shortName}" <${process.env.OUTREACH_FROM}>`;

/** Send one email to an address of ours, to see exactly what a business would get. */
export async function sendTest(p: Prospect, to: string) {
  if (!smtpReady()) throw new Error("No outreach mailbox is connected yet (OUTREACH_SMTP_URL, OUTREACH_FROM).");
  const s = await getOutreachSettings();
  const m = renderEmail(p, s);
  await (await transport()).sendMail({ from: fromHeader(s), to, subject: `[TEST] ${m.subject}`, text: m.text, html: m.html });
}

/**
 * Send approved emails: only on the live site, only with a mailbox and a mailing address, weekdays
 * in business hours, no more than the daily cap, with a pause between each so it reads like a person.
 */
export async function sendApproved(opts: { limit?: number; budgetMs?: number } = {}): Promise<{ sent: SendOutcome[]; note?: string }> {
  const s = await getOutreachSettings();
  if (!isLive()) return { sent: [], note: "Emails to businesses only go out from the live site (this is a preview)." };
  if (!smtpReady()) return { sent: [], note: "No outreach mailbox is connected yet." };
  if (!s.mailingAddress.trim()) return { sent: [], note: "Add the mailing address first: the law requires it in every email." };
  const left = Math.min(s.dailyCap, HARD_CAP) - (await sentToday());
  if (left <= 0) return { sent: [], note: `Today's limit of ${s.dailyCap} is reached.` };

  const db = await getDb();
  const queue = (await db.select().from(t.prospects).where(eq(t.prospects.status, "approved")).orderBy(t.prospects.reviewedAt).limit(60))
    .filter((p) => inBusinessHours(p.province))
    .slice(0, Math.min(left, opts.limit ?? left));
  if (!queue.length) return { sent: [], note: "Nothing approved can go out right now (weekdays 9:00 to 4:30 their time)." };

  const tx = await transport();
  const started = Date.now();
  const budget = opts.budgetMs ?? 240_000;
  const sent: SendOutcome[] = [];
  for (const [i, p] of queue.entries()) {
    if (Date.now() - started > budget) break;
    if (await isSuppressed(p.email)) {
      await db.update(t.prospects).set({ status: "unsubscribed" }).where(eq(t.prospects.id, p.id));
      continue;
    }
    // Claim it first so two runs can never send the same email twice.
    const claimed = await db.update(t.prospects).set({ status: "sent", sentAt: new Date() })
      .where(and(eq(t.prospects.id, p.id), eq(t.prospects.status, "approved"))).returning({ id: t.prospects.id });
    if (!claimed.length) continue;
    const m = renderEmail(p, s);
    try {
      const info = await tx.sendMail({
        from: fromHeader(s), to: p.email, subject: m.subject, text: m.text, html: m.html,
        headers: {
          "List-Unsubscribe": `<${site.url}/api/u/${p.token}>, <mailto:${process.env.OUTREACH_FROM}?subject=unsubscribe>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      await db.update(t.prospects).set({ sentFrom: process.env.OUTREACH_FROM, messageId: info.messageId ?? null, sendError: null }).where(eq(t.prospects.id, p.id));
      sent.push({ id: p.id, company: p.company, ok: true });
    } catch (e) {
      const error = e instanceof Error ? e.message.slice(0, 300) : "send failed";
      await db.update(t.prospects).set({ status: "approved", sentAt: null, sendError: error }).where(eq(t.prospects.id, p.id));
      sent.push({ id: p.id, company: p.company, ok: false, error });
      if (/auth|login|credentials|535|534/i.test(error)) break; // mailbox problem: stop, don't hammer it
    }
    if (i < queue.length - 1) await new Promise((r) => setTimeout(r, 9_000 + Math.random() * 9_000));
  }
  return { sent };
}

/* ---------------- lists for the CRM ---------------- */

export const STATUS_LABEL: Record<Prospect["status"], string> = {
  review: "To review", approved: "Approved, waiting to send", sent: "Sent", replied: "Replied", not_interested: "Not interested",
  bounced: "Bounced", unsubscribed: "Unsubscribed", skipped: "Skipped",
};

export async function outreachCounts() {
  const db = await getDb();
  const rows = await db.select({ status: t.prospects.status, n: sql<number>`count(*)::int` }).from(t.prospects).groupBy(t.prospects.status);
  const c = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<Prospect["status"], number>>;
  return c;
}

/** Which prospects have since signed up as a shop or sent us a request. */
export async function conversions(ps: Prospect[]) {
  if (!ps.length) return new Map<string, string>();
  const known = await (async () => {
    const db = await getDb();
    const [shops, customers] = await Promise.all([
      db.select({ email: t.shops.email, website: t.shops.website }).from(t.shops),
      db.select({ email: t.customers.email }).from(t.customers),
    ]);
    return { shops, customers };
  })();
  const shopKeys = new Set<string>(), buyerKeys = new Set<string>();
  for (const s of known.shops) { shopKeys.add(s.email.toLowerCase()); const d = emailDomain(s.email); if (!isFreeMail(d)) shopKeys.add(d); const h = hostOf(s.website); if (h) shopKeys.add(h); }
  for (const c of known.customers) { buyerKeys.add(c.email.toLowerCase()); const d = emailDomain(c.email); if (!isFreeMail(d)) buyerKeys.add(d); }
  const out = new Map<string, string>();
  for (const p of ps) {
    const keys = [p.email, p.domain].filter(Boolean) as string[];
    if (keys.some((k) => shopKeys.has(k))) out.set(p.id, "Signed up as a shop");
    else if (keys.some((k) => buyerKeys.has(k))) out.set(p.id, "Sent a request");
  }
  return out;
}

/* ---------------- opt out ---------------- */

/** Unsubscribe by link: stop this address and the whole company domain, for good. */
export async function unsubscribeToken(token: string) {
  const db = await getDb();
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.token, token) });
  if (!p) return null;
  await suppress(p.email, "unsubscribed by link", true);
  if (p.status !== "unsubscribed") {
    await db.update(t.prospects).set({ status: "unsubscribed", outcomeAt: new Date() }).where(eq(t.prospects.id, p.id));
    const { logActivity } = await import("./activity");
    await logActivity("system", "outreach", "unsubscribed", `${p.company} (${p.email}) unsubscribed from outreach`, `/ops/outreach?tab=sent`);
  }
  return p;
}
