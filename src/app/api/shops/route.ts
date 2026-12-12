import { NextResponse } from "next/server";
import { z } from "zod";
import { looksAutomated, rateLimited, resolveFiles } from "@/lib/intake";
import { baseUrl, upsertShop } from "@/lib/jobs";
import { esc, layout, sendSafe, table, team } from "@/lib/mail";
import { getDb, schema } from "@/db";
import { newId } from "@/lib/ids";
import { shopSchema } from "@/lib/schemas";
import { site } from "@/lib/site";

export async function POST(request: Request) {
  if (rateLimited(request))
    return NextResponse.json({ error: "Too many submissions. Please email us instead." }, { status: 429 });
  const parsed = shopSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Please check the highlighted fields.", fields: z.flattenError(parsed.error).fieldErrors }, { status: 422 });
  const s = parsed.data;
  if (looksAutomated(s.hp, s.startedAt)) return NextResponse.json({ ok: true });

  try {
    const files = await resolveFiles("shops", s.draftId, s.files);
    const id = await upsertShop({
      name: s.company, contactName: s.contactName, email: s.email.toLowerCase(), phone: s.phone, city: s.city,
      website: s.website ? (s.website.startsWith("http") ? s.website : `https://${s.website}`) : null,
      processes: s.processes, equipment: s.equipment, materials: s.materials, envelope: s.envelope || null,
      certifications: s.certifications, certNotes: s.certNotes || null, volumes: s.volumes, capacity: s.capacity || null,
      leadTime: s.leadTime || null, employees: s.employees || null, notes: s.notes || null, status: "applied",
    });
    if (files.length) {
      const db = await getDb();
      await db.insert(schema.files).values(files.map((f) => ({ id: newId(), shopId: id, name: f.name, pathname: f.pathname, size: f.size, ext: f.ext })));
    }
    const origin = await baseUrl();
    await sendSafe({
      to: team(),
      replyTo: s.email,
      subject: `Shop application · ${s.company} (${s.city})`,
      html: layout({
        heading: `Shop application: ${esc(s.company)}`,
        body: table([["Contact", `${esc(s.contactName)} · ${esc(s.phone)} · ${esc(s.email)}`], ["City", esc(s.city)], ["Equipment", esc(s.equipment)], ["Certifications", esc(s.certifications.join(", "))], ["Capacity", esc(s.capacity)]]),
        cta: { href: `${origin}/ops/shops/${id}`, label: "Review in Ops" },
      }),
      text: `Shop application from ${s.company}`,
    });
  } catch (e) {
    console.error("[shop] failed", e);
    return NextResponse.json({ error: `We couldn't save your application. Please email ${site.email}.` }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
