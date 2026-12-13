import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as t } from "@/db";
import type { FindChatMessage } from "@/db/schema";
import { findEnabled } from "@/lib/find";
import { askPublicFind, IMAGE_TYPES } from "@/lib/find-public";
import { site } from "@/lib/site";

export const maxDuration = 90;

const MAX_TURNS = 30; // buyer messages per conversation
const MAX_PER_IP_HOUR = 40;
const MAX_FILES = 4; // drawings per conversation
const DAILY = Number(process.env.FIND_PUBLIC_DAILY_LIMIT ?? 1500); // buyer messages across the whole site per day

const body = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  page: z.string().max(200).optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).min(1).max(2 * MAX_TURNS + 2),
  attachment: z.object({
    name: z.string().max(200),
    type: z.enum([...IMAGE_TYPES, "application/pdf"]),
    data: z.string().max(5_000_000), // base64, about 3.7 MB of file
  }).optional(),
});

const sorry = (reply: string, status = 200) => NextResponse.json({ reply, stop: true }, { status });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  const last = parsed.success ? parsed.data.messages.at(-1) : undefined;
  if (!parsed.success || last?.role !== "user" || !last.text.trim()) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { id, messages, attachment, page } = parsed.data;

  if (!findEnabled()) return sorry(`I'm not switched on just yet. You can send your drawings with the quote form, or email ${site.email}, and the team will take it from there.`);

  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const ipHash = createHash("sha256").update(`${ip}|${process.env.SESSION_SECRET ?? "pp"}`).digest("hex").slice(0, 32);
  const db = await getDb();
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 3600_000);
  const dayStart = new Date(now.getTime() - 24 * 3600_000);

  const [chat] = await db.select().from(t.findChats).where(and(eq(t.findChats.id, id), eq(t.findChats.kind, "public")));
  if ((chat?.turns ?? 0) >= MAX_TURNS) return sorry(`We've covered a lot. To keep going, open the quote form or email ${site.email} and a person will pick it up.`);
  if (attachment && (chat?.files ?? 0) >= MAX_FILES) return sorry("That's as many files as I can look at in one chat. Add the rest on the quote form.");

  const [{ n: ipTurns }] = await db.select({ n: sql<number>`coalesce(sum(${t.findChats.turns}), 0)::int` }).from(t.findChats)
    .where(and(eq(t.findChats.ipHash, ipHash), gt(t.findChats.lastAt, hourAgo)));
  if (ipTurns >= MAX_PER_IP_HOUR) return sorry(`I need a short break. Try again in a little while, or email ${site.email}.`, 429);
  const [{ n: dayTurns }] = await db.select({ n: sql<number>`coalesce(sum(${t.findChats.turns}), 0)::int` }).from(t.findChats)
    .where(and(eq(t.findChats.kind, "public"), gt(t.findChats.lastAt, dayStart)));
  if (dayTurns >= DAILY) return sorry(`I'm very busy right now. Please use the quote form or email ${site.email}.`, 429);

  let result;
  try {
    result = await askPublicFind(messages, attachment);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return sorry("I'm a bit swamped. Give me a minute and try again.", 429);
    if (e instanceof Anthropic.BadRequestError && attachment) return sorry("I couldn't open that file. Try a clear photo (JPG or PNG) or a PDF under 3 MB.");
    console.error("[find-public]", e);
    return sorry(`Something went wrong on my side. Try again, or use the quote form or email ${site.email}.`, 500);
  }

  const at = now.toISOString();
  const log: FindChatMessage[] = [
    ...(chat?.messages ?? []),
    { role: "user", text: last.text.slice(0, 4000), at, ...(attachment ? { file: attachment.name } : {}) },
    { role: "assistant", text: result.reply, at: new Date().toISOString() },
  ];
  const row = {
    ipHash, lastAt: new Date(), turns: (chat?.turns ?? 0) + 1, files: (chat?.files ?? 0) + (attachment ? 1 : 0),
    messages: log, ...(result.draft ? { draft: result.draft } : {}),
  };
  try {
    if (chat) await db.update(t.findChats).set(row).where(eq(t.findChats.id, id));
    else await db.insert(t.findChats).values({ id, page: page ?? null, ...row });
  } catch (e) {
    console.error("[find-public] could not save chat", e);
  }

  return NextResponse.json({ reply: result.reply, draft: result.draft ?? null });
}
