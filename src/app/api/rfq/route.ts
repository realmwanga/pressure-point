import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as t } from "@/db";
import { looksAutomated, rateLimited, resolveFiles } from "@/lib/intake";
import { baseUrl, createJob } from "@/lib/jobs";
import { autoBrief } from "@/lib/designs";
import { esc, layout, sendSafe, table, team } from "@/lib/mail";
import { fmtMm } from "@/lib/dxf";
import { rfqSchema } from "@/lib/schemas";
import { site } from "@/lib/site";

export async function POST(request: Request) {
  if (rateLimited(request))
    return NextResponse.json({ error: "Too many submissions. Please email us instead." }, { status: 429 });

  const parsed = rfqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
  {
    const issues = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    console.warn("[rfq] rejected", issues);
    return NextResponse.json({ error: "Please check the highlighted fields.", issues, fields: z.flattenError(parsed.error).fieldErrors }, { status: 422 });
  }
  const r = parsed.data;
  if (looksAutomated(r.hp, r.startedAt)) return NextResponse.json({ ref: "PP-0000", token: "" });

  let files;
  try {
    files = await resolveFiles("rfq", r.draftId, r.files);
  } catch (e) {
    console.error("[rfq] file check failed", e);
    return NextResponse.json({ error: "One of the files didn't finish uploading. Please remove it and try again." }, { status: 400 });
  }

  let job;
  try {
    job = await createJob({
      ...r,
      referral: r.referral || (r.findChat ? "FIND chat" : ""),
      parts: r.parts.map((p) => ({ ...p, fileKey: files.some((f) => f.key === p.fileKey) ? p.fileKey : undefined })),
      files,
    });
  } catch (e) {
    console.error("[rfq] could not save", e);
    return NextResponse.json({ error: `We couldn't save your RFQ. Please email it to ${site.email}.` }, { status: 500 });
  }

  if (r.noDrawing) {
    try {
      await autoBrief(job.jobId);
    } catch (e) {
      console.error("[rfq] could not brief the designer", e);
    }
  }

  if (r.findChat) {
    try {
      const db = await getDb();
      await db.update(t.findChats).set({ rfqRef: job.ref }).where(eq(t.findChats.id, r.findChat));
    } catch (e) {
      console.error("[rfq] could not link FIND chat", e);
    }
  }

  const origin = await baseUrl();
  const partsText = r.parts
    .map((p, i) => {
      const f = files.find((x) => x.key === p.fileKey);
      const dims = f?.dxf ? ` · ${fmtMm(f.dxf.width)} × ${fmtMm(f.dxf.height)}` : "";
      return `${i + 1}. ${p.name} — ${p.quantity} pcs · ${p.material} · ${p.thickness}${dims}`;
    })
    .join("\n");
  const due = r.requiredBy ? `${r.requiredBy}${r.dateFlexible ? " (flexible)" : ""}` : "Flexible";

  await Promise.all([
    sendSafe({
      to: team(),
      replyTo: r.email,
      subject: `New RFQ ${job.ref} · ${r.company} · ${r.parts.length} part${r.parts.length > 1 ? "s" : ""}`,
      html: layout({
        heading: `New RFQ ${esc(job.ref)}${r.noDrawing ? " · needs a drawing" : ""}`,
        intro: `${esc(r.company)} · ${esc(r.name)} · due ${esc(due)}${r.nda ? ` · <strong style="color:#b42318">NDA requested</strong>` : ""}`,
        body: table([["Parts", esc(partsText)], ["Files", esc(files.map((f) => f.name).join("\n"))], ["Notes", esc(r.notes)]]),
        cta: { href: `${origin}/ops/jobs/${job.jobId}`, label: "Open in Ops" },
      }),
      text: `New RFQ ${job.ref} from ${r.company}\n${partsText}\n${origin}/ops/jobs/${job.jobId}`,
    }),
    sendSafe({
      to: [r.email],
      subject: `We have your RFQ (${job.ref})`,
      html: layout({
        heading: "Thanks, we have your RFQ.",
        intro: `Hi ${esc(r.name.split(" ")[0])}, request <strong>${esc(job.ref)}</strong> is in. ${r.noDrawing ? "Our SolidWorks designer will look at what you sent and we'll email you a price for the drawing. You pay us for it, you check the drawing before anything is cut, and once you approve it you'll have a firm quote for the cutting in ${esc(site.quoteTurnaround)}." : `We'll check your files, get it priced by the right shop and send you one firm quote in ${esc(site.quoteTurnaround)}.`}${r.nda ? " You asked for an NDA, so we'll send that first." : ""}`,
        body: table([["Reference", esc(job.ref)], ["Parts", esc(partsText)], ["Needed", esc(due)]]),
        cta: { href: `${origin}/t/${job.token}`, label: "Track this request" },
      }),
      text: `We have your RFQ ${job.ref}. Track it: ${origin}/t/${job.token}`,
    }),
  ]);

  return NextResponse.json({ ref: job.ref, token: job.token });
}
