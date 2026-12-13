import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { currentUser, displayName } from "@/lib/auth";
import { askFind, findEnabled } from "@/lib/find";
import { and, eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { FindChatMessage } from "@/db/schema";

export const maxDuration = 120;

const body = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).optional(),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(8000) })).min(1).max(40),
});

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!findEnabled()) return NextResponse.json({ reply: "FIND isn't switched on yet. Add ANTHROPIC_API_KEY in Vercel → Settings → Environment Variables, then redeploy." });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    const reply = await askFind(parsed.data.messages, displayName(user));
    if (parsed.data.id) await saveTeamChat(parsed.data.id, user, parsed.data.messages.at(-1)!.text, reply);
    return NextResponse.json({ reply });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "FIND is busy. Try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "FIND's API key is wrong or expired. Check ANTHROPIC_API_KEY in Vercel." }, { status: 500 });
    console.error("[find]", e);
    return NextResponse.json({ error: "FIND hit a problem. Try again." }, { status: 500 });
  }
}

/** Keep a record of every back-office FIND conversation, by who asked. Never breaks the reply. */
async function saveTeamChat(id: string, user: string, question: string, reply: string) {
  try {
    const db = await getDb();
    const chatId = `t-${id}`.slice(0, 64);
    const [chat] = await db.select().from(t.findChats).where(and(eq(t.findChats.id, chatId), eq(t.findChats.kind, "team"), eq(t.findChats.userEmail, user)));
    const now = new Date();
    const log: FindChatMessage[] = [
      ...(chat?.messages ?? []),
      { role: "user", text: question.slice(0, 8000), at: now.toISOString() },
      { role: "assistant", text: reply, at: new Date().toISOString() },
    ];
    if (chat) await db.update(t.findChats).set({ messages: log, lastAt: new Date(), turns: chat.turns + 1 }).where(eq(t.findChats.id, chatId));
    else await db.insert(t.findChats).values({ id: chatId, kind: "team", userEmail: user, ipHash: "team", page: "CRM", messages: log, turns: 1, startedAt: now, lastAt: new Date() });
  } catch (e) {
    console.error("[find] could not save team chat", e);
  }
}
