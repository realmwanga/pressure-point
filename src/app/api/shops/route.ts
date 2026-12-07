import { NextResponse } from "next/server";
import { z } from "zod";
import { refId } from "@/lib/ids";
import { looksAutomated, rateLimited, resolveFiles } from "@/lib/intake";
import { notifyShop } from "@/lib/notify";
import { shopSchema } from "@/lib/schemas";
import { saveShop } from "@/lib/store";
import { site } from "@/lib/site";

export async function POST(request: Request) {
  if (rateLimited(request))
    return NextResponse.json({ error: "Too many submissions. Please email us instead." }, { status: 429 });

  const parsed = shopSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Please check the highlighted fields.", fields: z.flattenError(parsed.error).fieldErrors }, { status: 422 });
  const shop = parsed.data;

  const ref = refId("SHOP");
  if (looksAutomated(shop.hp, shop.startedAt)) return NextResponse.json({ ref });

  let links;
  try {
    links = await resolveFiles(request, "shops", shop.draftId, shop.files);
  } catch (e) {
    console.error("[shop] file check failed", e);
    return NextResponse.json({ error: "One of the files didn't finish uploading. Please remove it and try again." }, { status: 400 });
  }

  const [stored, notified] = await Promise.allSettled([saveShop(ref, shop, links), notifyShop(ref, shop, links)]);
  if (stored.status === "rejected") console.error(`[shop ${ref}] store failed`, stored.reason);
  if (notified.status === "rejected") console.error(`[shop ${ref}] notify failed`, notified.reason);
  if (stored.status === "rejected" && notified.status === "rejected")
    return NextResponse.json({ error: `We couldn't save your application. Please email ${site.email}.` }, { status: 500 });

  return NextResponse.json({ ref });
}
