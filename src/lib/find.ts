import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { getDb, schema as t } from "@/db";
import { and, desc, eq, gt } from "drizzle-orm";
import { getJob, getPricing, listJobs, listShops } from "./jobs";
import { qcSummary } from "./qc";
import { money } from "./money";
import { laserSummary, rankShops, thicknessSummary } from "./shop-profile";
import { site } from "./site";

/**
 * FIND v1: the back-office assistant for the Pressure Point team.
 * Read-only. It looks things up in our own database and drafts messages,
 * but it never changes a job, sends anything or talks to customers or shops.
 */

export const findEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

const SYSTEM = `You are FIND, the back-office assistant inside the ${site.name} CRM. You help the two partners, Jake (sales, shops) and Mwanga (marketing, tech), run a laser-cutting brokerage: customers anywhere in Canada, partner shops in ${site.shopRegion}.

How the business works:
- Customers send DXFs through the website. Each request becomes a job (PP-1001, PP-1002...).
- We never own a machine. We send each job to one approved partner shop (direct assign is the default; asking several shops to bid is optional). The shop sends one total price and the working days it needs.
- We add our margin and send the customer one firm quote. Shops never see who the customer is, and customers never see which shop cut the part.
- When the customer accepts, the shop gets the go-ahead, cuts, marks the job ready, and we deliver. We write the shop's invoice (self-billing) and pay shops within 7 days of pickup.
- Scope right now is laser cutting only.
- Buyers can also chat with a public version of FIND on the website, which helps them fill in a request (it never quotes prices). The customer_chats tool shows those conversations.

How to answer:
- Use the tools to look up real data before answering anything about jobs, shops, quotes or prices. Never guess a number, a name or a date. If the data isn't there, say so plainly.
- Be brief and concrete. Lead with the answer. Use job refs and shop names. Money in CAD.
- Mention shop names and customer names together only because this is the internal team; never put a customer's name in a draft meant for a shop, or a shop's name in a draft meant for a customer.
- When asked to write a text or email, write it ready to paste: short, plain, friendly, no emoji, signed as Pressure Point. You can't send it; the team sends it.
- You can't change anything in the system. If asked to, say which button in the CRM does it.
- If a request is outside the business (or you'd need data we don't have), say so in one line.`;

const json = (v: unknown) => JSON.stringify(v, null, 1);

function tools() {
  return [
    betaZodTool({
      name: "list_jobs",
      description: "List jobs with status, customer, needed-by date, part count and the latest quote value. Use for pipeline questions.",
      inputSchema: z.object({
        status: z.enum(["open", "all", "new", "quoting", "quoted", "ordered", "in_production", "ready", "shipped", "delivered", "lost", "cancelled"]).describe("open = everything not delivered, lost or cancelled"),
      }),
      run: async ({ status }) => {
        const rows = await listJobs();
        const closed = ["delivered", "lost", "cancelled"];
        const pick = rows.filter((r) => (status === "all" ? true : status === "open" ? !closed.includes(r.status) : r.status === status));
        return json(pick.slice(0, 60).map((r) => ({
          ref: r.ref, status: r.status, customer: r.company, contact: r.contact, needed: r.requiredBy ?? (r.dateFlexible ? "flexible" : null),
          parts: r.parts, pcs: r.qty, shopPrices: r.shopQuotes, shopsAsked: r.shopRequests,
          quoteSubtotal: r.quoteTotal != null ? money(r.quoteTotal) : null,
          margin: r.quoteTotal != null && r.quoteCost != null ? money(r.quoteTotal - r.quoteCost) : null,
          updated: r.updatedAt.toISOString().slice(0, 16),
        })));
      },
    }),
    betaZodTool({
      name: "get_job",
      description: "Everything about one job: customer, parts (material, thickness, qty, size), which shops were asked and their prices, quotes sent, quality check (PP-QC: readings, open holds, WHERE THE FINISHED PARTS ARE at the shop), and the recent timeline. Use for 'where are the parts for PP-xxxx'.",
      inputSchema: z.object({ ref: z.string().describe("Job ref like PP-1004") }),
      run: async ({ ref }) => {
        const db = await getDb();
        const job = await db.query.jobs.findFirst({ where: eq(t.jobs.ref, ref.trim().toUpperCase()) });
        if (!job) return `No job ${ref}.`;
        const f = (await getJob(job.id))!;
        const dxf = new Map(f.files.map((x) => [x.id, x.dxf]));
        return json({
          ref: job.ref, status: job.status, needed: job.requiredBy, delivery: job.deliveryMethod === "pickup" ? "customer pickup" : job.deliveryAddress,
          customer: { company: f.customer.company, name: f.customer.name, email: f.customer.email, phone: f.customer.phone },
          notes: job.notes, internalNotes: job.internalNotes, customerPo: job.customerPo,
          parts: f.parts.map((p) => {
            const d = p.fileId ? dxf.get(p.fileId) : null;
            return { n: p.idx, name: p.name, qty: p.quantity, material: p.material, thickness: p.thickness, edge: p.finish, sizeMm: d ? `${Math.round(d.width)} x ${Math.round(d.height)}` : null };
          }),
          shops: f.requests.map(({ r, shop }) => ({ shop: shop.name, status: r.status, price: r.totalCents != null ? money(r.totalCents) : null, days: r.leadDays, note: r.shopNotes, asked: r.sentAt.toISOString().slice(0, 10) })),
          quotes: f.quotes.map((q) => ({ number: q.number, status: q.status, subtotal: money(q.subtotalCents), total: money(q.totalCents), cost: money(q.costCents), margin: money(q.subtotalCents - q.costCents), leadDays: q.leadDays, validUntil: q.validUntil })),
          qualityCheck: await qcSummary(job.id),
          timeline: f.events.slice(0, 15).map((e) => `${e.at.toISOString().slice(0, 16)} ${e.actor}: ${e.message}`),
        });
      },
    }),
    betaZodTool({
      name: "list_shops",
      description: "Partner shops with status (applied/approved/paused/declined), whether they're taking jobs this week, laser, max thickness per material, capacity, turnaround, contact and job history counts.",
      inputSchema: z.object({ status: z.enum(["all", "approved", "applied"]).describe("Filter by status") }),
      run: async ({ status }) => {
        const shops = await listShops();
        const db = await getDb();
        const reqs = await db.select({ shopId: t.shopRequests.shopId, status: t.shopRequests.status }).from(t.shopRequests);
        return json(shops.filter((s) => status === "all" || s.status === status).map((s) => {
          const mine = reqs.filter((r) => r.shopId === s.id);
          return {
            name: s.name, status: s.status, takingJobs: s.available, town: s.city, contact: `${s.contactName} ${s.phone ?? ""}`.trim(),
            laser: laserSummary(s.laser) ?? s.equipment, cutsUpTo: thicknessSummary(s.maxThickness) || null, alsoDoes: s.extras,
            room: s.hours, turnaround: s.turnaround, delivers: s.delivers, rating: s.rating, internalNotes: s.internalNotes,
            asked: mine.length, priced: mine.filter((r) => ["quoted", "awarded", "not_awarded"].includes(r.status)).length, won: mine.filter((r) => r.status === "awarded").length,
            signedUp: s.createdAt.toISOString().slice(0, 10),
          };
        }));
      },
    }),
    betaZodTool({
      name: "match_shops",
      description: "Rank approved shops for a job by whether they can cut every part (material, thickness, bed size) and are taking jobs. Use for 'who should cut PP-xxxx'.",
      inputSchema: z.object({ ref: z.string().describe("Job ref like PP-1004") }),
      run: async ({ ref }) => {
        const db = await getDb();
        const job = await db.query.jobs.findFirst({ where: eq(t.jobs.ref, ref.trim().toUpperCase()) });
        if (!job) return `No job ${ref}.`;
        const f = (await getJob(job.id))!;
        const dxf = new Map(f.files.map((x) => [x.id, x.dxf]));
        const parts = f.parts.map((p) => ({ idx: p.idx, material: p.material, thickness: p.thickness, width: p.fileId ? dxf.get(p.fileId)?.width : undefined, height: p.fileId ? dxf.get(p.fileId)?.height : undefined }));
        const ranked = rankShops(await listShops(), parts);
        return ranked.length ? json(ranked.map((r) => ({ shop: r.shop.name, fits: r.fit.fits, ok: r.fit.ok, problems: r.fit.problems, unknown: r.fit.unknown }))) : "No approved laser shops yet.";
      },
    }),
    betaZodTool({
      name: "pricing_rules",
      description: "Our current pricing settings: markup, minimum margin, minimum order, HST, quote validity, buffer days.",
      inputSchema: z.object({}),
      run: async () => {
        const p = await getPricing();
        return json({ markupPct: p.markupPct, minMargin: money(p.minMarginCents), minOrder: money(p.minOrderCents), hstPct: p.taxPct, quoteValidDays: p.quoteValidDays, bufferDays: p.bufferDays });
      },
    }),
    betaZodTool({
      name: "customer_chats",
      description: "Recent conversations buyers had with FIND on the public website: what they asked, whether they sent a drawing, what request FIND filled in, and whether they sent it as an RFQ (job ref). Use for 'what are people asking', follow-ups on chats that didn't send.",
      inputSchema: z.object({ days: z.number().int().min(1).max(60).describe("How far back"), onlyUnsent: z.boolean().describe("Only chats where a request was filled in but never sent") }),
      run: async ({ days, onlyUnsent }) => {
        const db = await getDb();
        const rows = await db.select().from(t.findChats).where(and(eq(t.findChats.kind, "public"), gt(t.findChats.lastAt, new Date(Date.now() - days * 864e5)))).orderBy(desc(t.findChats.lastAt)).limit(40);
        const pick = onlyUnsent ? rows.filter((r) => r.draft && !r.rfqRef) : rows;
        return pick.length ? json(pick.map((r) => ({
          when: r.lastAt.toISOString().slice(0, 16), messages: r.turns, files: r.files, sentAs: r.rfqRef,
          draft: r.draft, transcript: r.messages.slice(-12).map((m) => `${m.role === "user" ? "Buyer" : "FIND"}${m.file ? ` [sent ${m.file}]` : ""}: ${m.text.slice(0, 400)}`),
        }))) : "No customer chats in that window.";
      },
    }),
    betaZodTool({
      name: "recent_activity",
      description: "The latest events across all jobs (RFQs in, shop prices, quotes sent, orders, status changes). Use for 'what happened today'.",
      inputSchema: z.object({ limit: z.number().int().min(5).max(80).describe("How many events") }),
      run: async ({ limit }) => {
        const db = await getDb();
        const rows = await db.select({ at: t.events.at, actor: t.events.actor, message: t.events.message, ref: t.jobs.ref })
          .from(t.events).innerJoin(t.jobs, eq(t.jobs.id, t.events.jobId)).orderBy(desc(t.events.at)).limit(limit);
        return rows.map((r) => `${r.at.toISOString().slice(0, 16)} ${r.ref} ${r.actor}: ${r.message}`).join("\n") || "Nothing yet.";
      },
    }),
  ];
}

export type FindTurn = { role: "user" | "assistant"; text: string };

export async function askFind(history: FindTurn[], user: string): Promise<string> {
  const client = new Anthropic();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto", weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(-20).map((m) => ({ role: m.role, content: m.text }));
  if (messages[0]?.role === "assistant") messages.shift();
  messages[messages.length - 1] = {
    role: "user",
    content: `${messages[messages.length - 1].content as string}\n\n(Asked by ${user}. Today is ${today}.)`,
  };

  const final = await client.beta.messages.toolRunner({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    tools: tools(),
    max_iterations: 8,
    messages,
  });

  if (final.stop_reason === "refusal") return "I can't help with that one.";
  const text = final.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
  return text || "I couldn't find an answer to that. Try asking another way.";
}
