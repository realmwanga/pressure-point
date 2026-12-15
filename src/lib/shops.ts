import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Shop } from "@/db/schema";
import { newId, newToken } from "./ids";
import { baseUrl, logEvent } from "./jobs";
import { logActivity } from "./activity";
import { esc, layout, sendSafe, table, team } from "./mail";
import type { JoinInput } from "./schemas";
import { laserSummary, smsHref, thicknessSummary } from "./shop-profile";
import { site } from "./site";

/**
 * Shop onboarding: sign-up from /join, approval in ops, and the shop's own
 * no-login home page /shop/<token> (availability + their jobs).
 */

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

function profileFields(v: JoinInput) {
  const laser = { type: v.laserType, kw: v.laserKw, bed: v.laserBed, ...(v.laserMore ? { more: v.laserMore } : {}) };
  const thick = Object.fromEntries(Object.entries(v.maxThickness).filter(([, x]) => x));
  return {
    name: v.company, city: v.city, contactName: v.contactName, phone: v.phone, email: v.email.toLowerCase(),
    laser, maxThickness: thick, extras: v.extras, stock: v.stock || null, hours: v.hours || null,
    turnaround: v.turnaround || null, delivers: v.delivers || null,
    payoutMethod: v.payoutMethod || null, payoutTo: v.payoutTo || null, legalName: v.legalName || null, hstNumber: v.hstNumber || null,
    // keep the older free-text columns filled so every ops screen reads well
    equipment: [laserSummary(laser), v.laserMore].filter(Boolean).join("\n") || null,
    envelope: v.laserBed ? `${v.laserBed} bed` : null,
    materials: Object.entries(thick).filter(([, x]) => x !== "No").map(([k]) => k),
    capacity: v.hours || null,
    leadTime: v.turnaround || null,
    processes: ["laser-cutting", ...(v.extras.includes("Bending") ? ["forming"] : []), ...(v.extras.includes("Welding") ? ["welding"] : [])],
  };
}

export async function createShopFromJoin(v: JoinInput) {
  const db = await getDb();
  const email = v.email.toLowerCase();
  // Same email signing up twice updates the first application instead of making a duplicate.
  const existing = await db.query.shops.findFirst({ where: eq(t.shops.email, email) });
  const fields = profileFields(v);
  let id: string, token: string;
  if (existing) {
    id = existing.id;
    token = existing.token ?? newToken();
    await db.update(t.shops).set({ ...fields, token, agreedAt: existing.agreedAt ?? new Date() }).where(eq(t.shops.id, id));
  } else {
    id = newId();
    token = newToken();
    await db.insert(t.shops).values({ ...fields, id, token, status: "applied", agreedAt: new Date() });
  }
  await logActivity(`shop:${v.company}`, "shop", "shop_signup", existing ? `Signed up again from ${v.city} (updated their application)` : `Signed up from ${v.city}, contact ${v.contactName}`, `/ops/shops/${id}`);
  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    replyTo: email,
    subject: `New shop: ${v.company} (${v.city})`,
    html: layout({
      heading: `${esc(v.company)} wants to join`,
      intro: `Give ${esc(v.contactName.split(" ")[0])} a call, then approve them in Ops.`,
      body: table([
        ["Contact", `${esc(v.contactName)} · <a href="tel:${esc(v.phone)}">${esc(v.phone)}</a> · ${esc(email)}`],
        ["Town", esc(v.city)],
        ["Laser", esc(laserSummary(fields.laser))],
        ["Cuts up to", esc(thicknessSummary(fields.maxThickness))],
        ["Also does", esc(v.extras.join(", ") || "Laser only")],
        ["Capacity", esc([v.hours, v.turnaround].filter(Boolean).join(" · "))],
      ]),
      cta: { href: `${origin}/ops/shops/${id}`, label: "Review in Ops" },
    }),
    text: `New shop: ${v.company} (${v.city}). ${v.contactName} ${v.phone}. Review: ${origin}/ops/shops/${id}`,
  });
  await sendSafe({
    to: [email],
    subject: `Thanks for signing up, ${v.company}`,
    html: layout({
      heading: "Got it. We’ll call you.",
      intro: `Hi ${esc(v.contactName.split(" ")[0])}, thanks for signing up ${esc(v.company)} with ${esc(site.name)}. We’ll call you within one working day to say hello and switch your shop on.`,
      body: `<p style="margin:0">Your shop page is below. Keep this email: it’s where your jobs will show up. No password needed.</p>`,
      cta: { href: `${origin}/shop/${token}`, label: "Your shop page" },
    }),
    text: `Thanks for signing up ${v.company}. We'll call you within one working day. Your shop page: ${origin}/shop/${token}`,
  });
  return { id, token };
}

export async function updateShopFromJoin(token: string, v: JoinInput) {
  if (!TOKEN.test(token)) throw new Error("Not found");
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.token, token) });
  if (!shop) throw new Error("Not found");
  const { processes, ...fields } = profileFields(v);
  // Ops may have added processes by hand; keep them.
  await db.update(t.shops).set({ ...fields, processes: [...new Set([...shop.processes, ...processes])] }).where(eq(t.shops.id, shop.id));
  await logActivity(`shop:${v.company}`, "shop", "shop_profile", "Updated their shop profile", `/ops/shops/${shop.id}`);
  return shop.id;
}

/** Older rows (added by hand before /join existed) get a home-page token on first use. */
export async function ensureShopToken(shop: Shop) {
  if (shop.token) return shop.token;
  const db = await getDb();
  const token = newToken();
  await db.update(t.shops).set({ token }).where(eq(t.shops.id, shop.id));
  return token;
}

export function welcomeText(shop: Pick<Shop, "contactName" | "name">, url: string) {
  return `Hi ${shop.contactName.split(" ")[0]}, it's ${site.shortName}. ${shop.name} is approved. New jobs will come to this number by text. Your shop page (bookmark it): ${url}`;
}

export async function approveShop(id: string, actor: string) {
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, id) });
  if (!shop) throw new Error("Shop not found");
  const token = await ensureShopToken(shop);
  await db.update(t.shops).set({ status: "approved", approvedAt: shop.approvedAt ?? new Date(), available: true }).where(eq(t.shops.id, id));
  const origin = await baseUrl();
  const url = `${origin}/shop/${token}`;
  await sendSafe({
    to: [shop.email],
    subject: `${shop.name} is approved`,
    html: layout({
      heading: "You’re in.",
      intro: `Hi ${esc(shop.contactName.split(" ")[0])}, ${esc(shop.name)} is approved as a ${esc(site.name)} shop. When we have a job that fits your laser, we’ll text you a link. Open it, send one price for the whole job, done.`,
      body: table([
        ["How jobs arrive", "By text, with a link. Email too."],
        ["Your price", "One total for the job, firm for 14 days"],
        ["Getting paid", "We write your invoice. Paid within 7 days of pickup."],
        ["Questions", esc(site.email)],
      ]),
      cta: { href: url, label: "Your shop page" },
      footer: "Busy for a while? Tap “Busy, pause jobs” on your shop page and we’ll stop sending until you switch back.",
    }),
    text: welcomeText(shop, url),
  });
  void actor;
  return { name: shop.name, url, sms: smsHref(shop.phone, welcomeText(shop, url)) };
}

export async function setShopStatus(id: string, status: "applied" | "paused" | "declined") {
  const db = await getDb();
  const [row] = await db.update(t.shops).set({ status }).where(eq(t.shops.id, id)).returning({ name: t.shops.name });
  return row?.name ?? null;
}

/* ---------------- the shop's own page ---------------- */

export async function shopHomeByToken(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.token, token) });
  if (!shop) return null;
  const rows = await db
    .select({
      token: t.shopRequests.token, status: t.shopRequests.status, totalCents: t.shopRequests.totalCents, leadDays: t.shopRequests.leadDays,
      sentAt: t.shopRequests.sentAt, respondBy: t.shopRequests.respondBy,
      ref: t.jobs.ref, jobStatus: t.jobs.status, requiredBy: t.jobs.requiredBy,
    })
    .from(t.shopRequests)
    .innerJoin(t.jobs, eq(t.jobs.id, t.shopRequests.jobId))
    .where(and(eq(t.shopRequests.shopId, shop.id), inArray(t.shopRequests.status, ["sent", "viewed", "quoted", "awarded"])))
    .orderBy(desc(t.shopRequests.sentAt));
  return {
    shop,
    toPrice: rows.filter((r) => r.status === "sent" || r.status === "viewed"),
    priced: rows.filter((r) => r.status === "quoted"),
    making: rows.filter((r) => r.status === "awarded" && ["ordered", "in_production", "ready"].includes(r.jobStatus)),
    done: rows.filter((r) => r.status === "awarded" && ["shipped", "delivered"].includes(r.jobStatus)).slice(0, 5),
  };
}

export async function setAvailability(token: string, available: boolean) {
  if (!TOKEN.test(token)) return;
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.token, token) });
  if (!shop || shop.available === available) return;
  await db.update(t.shops).set({ available, availableAt: new Date() }).where(eq(t.shops.id, shop.id));
  await logActivity(`shop:${shop.name}`, "shop", "shop_available", available ? "Taking work again" : "Busy, paused new jobs", `/ops/shops/${shop.id}`);
  const origin = await baseUrl();
  await sendSafe({
    to: team(),
    subject: `${shop.name} is ${available ? "taking work again" : "busy, paused"}`,
    html: layout({ heading: `${esc(shop.name)}: ${available ? "taking work" : "busy"}`, cta: { href: `${origin}/ops/shops/${shop.id}`, label: "Open shop" } }),
    text: `${shop.name} is ${available ? "taking work again" : "busy, paused"}`,
  });
}

/** Text body for sending a job to a shop from Jake's phone. */
export function jobText(ref: string, summary: string, url: string, shipBy: string | null) {
  const d = shipBy ? new Date(shipBy + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : null;
  return `New job from ${site.shortName}: ${ref}. ${summary}.${d ? ` Ship by ${d}.` : ""} Price it here: ${url}`;
}

export { logEvent };

/**
 * Delete a shop for good. A shop that was ever asked to quote is kept, because the jobs it priced
 * point at it: pause it or mark it "not a fit" instead.
 */
export async function deleteShop(id: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const db = await getDb();
  const shop = await db.query.shops.findFirst({ where: eq(t.shops.id, id) });
  if (!shop) return { ok: false, error: "Shop not found." };
  const used = await db.select({ id: t.shopRequests.id }).from(t.shopRequests).where(eq(t.shopRequests.shopId, id)).limit(1);
  if (used.length) return { ok: false, error: `${shop.name} has quoted on jobs, so it can't be deleted. Pause it or mark it "Not a fit" instead.` };
  await db.delete(t.shops).where(eq(t.shops.id, id)); // its uploaded files go with it (cascade)
  return { ok: true, name: shop.name };
}
