import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { currentUser, displayName } from "@/lib/auth";
import { askFind, findEnabled } from "@/lib/find";

export const maxDuration = 120;

const body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(8000) })).min(1).max(40),
});

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!findEnabled()) return NextResponse.json({ reply: "FIND isn't switched on yet. Add ANTHROPIC_API_KEY in Vercel → Settings → Environment Variables, then redeploy." });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  try {
    return NextResponse.json({ reply: await askFind(parsed.data.messages, displayName(user)) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "FIND is busy. Try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "FIND's API key is wrong or expired. Check ANTHROPIC_API_KEY in Vercel." }, { status: 500 });
    console.error("[find]", e);
    return NextResponse.json({ error: "FIND hit a problem. Try again." }, { status: 500 });
  }
}
