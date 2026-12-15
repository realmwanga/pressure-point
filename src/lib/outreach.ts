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
 *   add      A person finds a business themselves and adds its name and published email (free).
 *   check    The domain must take mail; if they give the page where the address is shown, our server
 *            opens it and refuses the business if the page says no unsolicited email.
 *   review   A person reads every email and approves or skips it. Nothing is sent before that.
 *   send     Approved emails go out from a normal mailbox (SMTP, not Resend), a few per weekday,
 *            in business hours, with our address and a working unsubscribe link (CASL).
 */

/* ---------------- settings ---------------- */

export type OutreachSettings = {
  senderName: string;
  senderTitle: string;
  mailingAddress: string; // CASL: every message must carry a valid mailing address
  shopSubject: string;
  shopBody: string;
  buyerSubject: string;
  buyerBody: string;
};

export const DEFAULT_OUTREACH: OutreachSettings = {
  senderName: "Jake Fehr",
  senderTitle: "",
  mailingAddress: "",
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
};

export async function getOutreachSettings(): Promise<OutreachSettings> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(t.settings.key, "outreach") });
  const { dailyCap: _c, autoSend: _a, ...saved } = (row?.value as Partial<OutreachSettings> & { dailyCap?: unknown; autoSend?: unknown }) ?? {};
  return { ...DEFAULT_OUTREACH, ...saved };
}

export async function saveOutreachSettings(v: Partial<OutreachSettings>) {
  const { dailyCap: _c, autoSend: _a, ...next } = { ...(await getOutreachSettings()), ...v } as OutreachSettings & { dailyCap?: unknown; autoSend?: unknown };
  const db = await getDb();
  await db.insert(t.settings).values({ key: "outreach", value: next }).onConflictDoUpdate({ target: t.settings.key, set: { value: next } });
  return next;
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
export function footer(p: Pick<Prospect, "token" | "sourceUrl" | "company" | "domain">, s: OutreachSettings) {
  const host = hostOf(p.sourceUrl) ?? p.domain;
  const sign = [s.senderName, s.senderTitle ? `${s.senderTitle}, ${site.name}` : site.name, site.url.replace(/^https?:\/\//, "")].join("\n");
  const legal = [
    `${site.name} · ${s.mailingAddress || "[mailing address missing]"}`,
    `We wrote because ${p.company} publishes this address${host ? ` on its website (${host})` : ""}.`,
    `No more emails from us: ${unsubscribeUrl(p.token)} or reply "stop".`,
  ].join("\n");
  return { sign, legal };
}

export const unsubscribeUrl = (token: string) => `${site.url}/u/${token}`;

/* ---------------- counting ---------------- */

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

/* ---------------- add by hand (free) ---------------- */

export type ManualInput = { kind: ProspectKind; company: string; email: string; contactName: string; phone: string; sourceUrl: string };

/**
 * A business someone found themselves. Only the name and email are required.
 * If they give the page where the address is published, we check it and keep the text around it as
 * proof (CASL); a page that refuses unsolicited email is refused. Without a page, the proof is their word.
 */
export async function addProspectByHand(m: ManualInput, by: string): Promise<{ ok: true; note?: string } | { ok: false; error: string }> {
  const email = m.email.trim().toLowerCase().replace(/^mailto:/, "");
  if (!m.company.trim()) return { ok: false, error: "Add the business name." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "That email address doesn't look right." };
  let sourceUrl = m.sourceUrl.trim();
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) sourceUrl = `https://${sourceUrl}`;
  if (sourceUrl && !hostOf(sourceUrl)) return { ok: false, error: "That web page address doesn't look right." };
  const domain = companyDomain(sourceUrl || null, email);
  const known = await knownContacts();
  if (known.emails.has(email)) return { ok: false, error: "We already have that address (or it asked us to stop)." };
  if (domain && known.domains.has(domain)) return { ok: false, error: `We already have someone at ${domain}, or they're a shop or customer already, or they asked us to stop.` };
  if (!(await takesMail(emailDomain(email)))) return { ok: false, error: "That email's domain doesn't receive mail. Check the spelling." };

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Winnipeg" });
  let evidence = `Added by ${by} on ${today}, who found the address published by the business.`;
  let note: string | undefined;
  if (sourceUrl) {
    const page = await checkPublished(sourceUrl, email);
    if (page.ok) evidence = page.evidence;
    else if (page.reason.startsWith("page refuses")) return { ok: false, error: `Can't use this one: the ${page.reason}.` };
    else { evidence = `${evidence} Automatic page check: ${page.reason}.`; note = "We couldn't read that page, so it's on your word."; }
  }
  const db = await getDb();
  try {
    await db.insert(t.prospects).values({
      id: newId(), kind: m.kind, segment: m.kind === "shop" ? "shop" : "buyer", company: m.company.trim().slice(0, 200),
      website: domain ? `https://${domain}` : null, domain, email,
      contactName: m.contactName.trim().slice(0, 120) || null, phone: m.phone.trim().slice(0, 40) || null,
      sourceUrl: sourceUrl || "(not recorded)", evidence: evidence.slice(0, 600), checkedAt: new Date(),
      search: `added by hand (${by})`, token: newToken(),
    });
  } catch {
    return { ok: false, error: "We already have that address." };
  }
  return { ok: true, note };
}
