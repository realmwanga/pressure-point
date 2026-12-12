import { NextResponse } from "next/server";
import { z } from "zod";
import { looksAutomated, rateLimited } from "@/lib/intake";
import { joinSchema } from "@/lib/schemas";
import { createShopFromJoin, updateShopFromJoin } from "@/lib/shops";
import { site } from "@/lib/site";

/** Shop sign-up from /join (new) and a shop editing its own details (with its token). */
export async function POST(request: Request) {
  if (rateLimited(request))
    return NextResponse.json({ error: "Too many tries. Please call or email us instead." }, { status: 429 });
  const parsed = joinSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Please check your answers.", fields: z.flattenError(parsed.error).fieldErrors }, { status: 422 });
  const v = parsed.data;
  try {
    if (v.token) {
      await updateShopFromJoin(v.token, v);
      return NextResponse.json({ ok: true, token: v.token });
    }
    if (looksAutomated(v.hp, v.startedAt)) return NextResponse.json({ ok: true });
    const { token } = await createShopFromJoin(v);
    return NextResponse.json({ ok: true, token });
  } catch (e) {
    console.error("[join] failed", e);
    return NextResponse.json({ error: `We couldn't save that. Please email ${site.email}.` }, { status: 500 });
  }
}
