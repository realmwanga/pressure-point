import { NextResponse } from "next/server";
import { z } from "zod";
import { refId } from "@/lib/ids";
import { baseUrl, looksAutomated, rateLimited, resolveFiles } from "@/lib/intake";
import { notifyRfq } from "@/lib/notify";
import { rfqSchema } from "@/lib/schemas";
import { saveRfq } from "@/lib/store";
import { site } from "@/lib/site";

export async function POST(request: Request) {
  if (rateLimited(request))
    return NextResponse.json({ error: "Too many submissions. Please email us instead." }, { status: 429 });

  const parsed = rfqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Please check the highlighted fields.", fields: z.flattenError(parsed.error).fieldErrors }, { status: 422 });
  const rfq = parsed.data;

  const ref = refId("RFQ");
  if (looksAutomated(rfq.hp, rfq.startedAt)) return NextResponse.json({ ref }); // silently drop

  let links;
  try {
    links = await resolveFiles(request, "rfq", rfq.draftId, rfq.files);
  } catch (e) {
    console.error("[rfq] file check failed", e);
    return NextResponse.json({ error: "One of the files didn't finish uploading. Please remove it and try again." }, { status: 400 });
  }

  // Store and notify independently: either one succeeding means the RFQ is not lost.
  const [stored, notified] = await Promise.allSettled([saveRfq(ref, rfq, links), notifyRfq(ref, rfq, links, process.env.TRACKER_URL)]);
  if (stored.status === "rejected") console.error(`[rfq ${ref}] store failed`, stored.reason);
  if (notified.status === "rejected") console.error(`[rfq ${ref}] notify failed`, notified.reason);
  if (stored.status === "rejected" && notified.status === "rejected")
    return NextResponse.json({ error: `We couldn't save your RFQ. Please email it to ${site.email}.` }, { status: 500 });

  console.info(`[rfq ${ref}] received from ${baseUrl(request)}`, { stored: stored.status, notified: notified.status });
  return NextResponse.json({ ref });
}
