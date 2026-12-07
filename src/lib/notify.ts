import { Resend } from "resend";
import { capabilities } from "./capabilities";
import { fmtBytes } from "./files";
import type { RfqInput, ShopInput } from "./schemas";
import { site } from "./site";
import { partLines, toleranceLabel, type FileLink } from "./store";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const title = (slug: string) => capabilities.find((c) => c.slug === slug)?.title ?? slug;

const team = () =>
  (process.env.TEAM_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export const mailMode = () => (process.env.RESEND_API_KEY && team().length ? "resend" : "log");

type Mail = { to: string[]; subject: string; html: string; text: string; replyTo?: string };

async function send(m: Mail) {
  if (mailMode() === "log") {
    console.info(`[mail:log] to=${m.to.join(",")} subject="${m.subject}"\n${m.text}`);
    return { mode: "log" as const };
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.MAIL_FROM || `JP Fehr <${site.email}>`,
    to: m.to,
    subject: m.subject,
    html: m.html,
    text: m.text,
    replyTo: m.replyTo,
  });
  if (error) throw new Error(`Resend: ${error.message}`);
  return { mode: "resend" as const };
}

/* ---------- layout ---------- */
const shell = (heading: string, body: string) => `<!doctype html><html><body style="margin:0;background:#f1efe9;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#131518">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1efe9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border:1px solid #131518">
<tr><td style="background:#131518;color:#f1efe9;padding:18px 24px;font:700 18px/1 Helvetica,Arial,sans-serif;letter-spacing:.04em">JP FEHR <span style="color:#e2521d">■</span></td></tr>
<tr><td style="padding:28px 24px 8px"><h1 style="margin:0 0 4px;font:800 24px/1.15 Helvetica,Arial,sans-serif">${heading}</h1></td></tr>
<tr><td style="padding:0 24px 28px;font-size:15px;line-height:1.55">${body}</td></tr>
</table></td></tr></table></body></html>`;

const rows = (pairs: [string, string | undefined][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #131518;margin-top:16px">` +
  pairs
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid #ddd;width:34%;font:12px/1.4 Menlo,monospace;text-transform:uppercase;letter-spacing:.06em;color:#5d636b">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid #ddd;white-space:pre-wrap">${v}</td></tr>`,
    )
    .join("") +
  `</table>`;

const fileList = (links: FileLink[]) =>
  links.length
    ? links.map((l) => `<a href="${esc(l.url)}" style="color:#b63b0e">${esc(l.name)}</a> <span style="color:#8a8f96">(${fmtBytes(l.size)})</span>`).join("<br>")
    : "<em>No files uploaded</em>";

/* ---------- RFQ ---------- */
export async function notifyRfq(ref: string, r: RfqInput, links: FileLink[], trackerUrl?: string) {
  const due = r.requiredBy ? `${r.requiredBy}${r.dateFlexible ? " (flexible)" : ""}` : "Flexible";
  const pairs: [string, string | undefined][] = [
    ["Company", esc(r.company)],
    ["Contact", `${esc(r.name)}${r.role ? `, ${esc(r.role)}` : ""}<br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.phone ? `<br>${esc(r.phone)}` : ""}`],
    ["Parts", esc(partLines(r))],
    ["Processes", esc(r.processes.map(title).join(", "))],
    ["Required by", esc(due)],
    ["Delivery", esc(r.delivery)],
    ["Tolerances", esc(toleranceLabel[r.tolerance] + (r.toleranceNotes ? ` — ${r.toleranceNotes}` : ""))],
    ["Certifications", esc([...r.certifications, r.certNotes].filter(Boolean).join(", "))],
    ["NDA", r.nda === "required" ? "<strong style=\"color:#b42318\">NDA required before sharing details</strong>" : "Standard confidentiality"],
    ["Notes", esc(r.description)],
    ["Files", fileList(links)],
    ["Heard about us", esc(r.referral)],
  ];
  const html = shell(
    `New RFQ · ${esc(ref)}`,
    `<p style="margin:0">${esc(r.company)} · ${r.parts.length} line item${r.parts.length > 1 ? "s" : ""} · due ${esc(due)}</p>` +
      rows(pairs) +
      (trackerUrl ? `<p style="margin-top:20px"><a href="${esc(trackerUrl)}" style="color:#b63b0e">Open in tracker →</a></p>` : ""),
  );
  const text = `New RFQ ${ref}\n${r.company} — ${r.name} <${r.email}> ${r.phone}\n\n${partLines(r)}\n\nRequired by: ${due}\nNDA: ${r.nda}\n\nFiles:\n${links.map((l) => `${l.name}: ${l.url}`).join("\n") || "none"}\n\n${r.description}`;

  const teamResult = await send({ to: team(), subject: `${ref} · ${r.company} · ${r.parts[0].name}${r.parts.length > 1 ? ` +${r.parts.length - 1}` : ""}`, html, text, replyTo: r.email });

  // Confirmation to the buyer. Failure here should not fail the submission.
  try {
    await send({
      to: [r.email],
      replyTo: team()[0],
      subject: `We have your RFQ (${ref})`,
      html: shell(
        "Thanks, we have your RFQ.",
        `<p>Hi ${esc(r.name.split(" ")[0])},</p>
<p>Your request <strong>${esc(ref)}</strong> is in. We'll review the package, match it with the right shop and come back to you with a quote, usually within ${esc(site.quoteTurnaround)}. If anything is missing we'll ask.</p>
${r.nda === "required" ? "<p>You asked for an NDA. We'll send that over before we ask for any further details.</p>" : ""}
<p>Reply to this email any time to add files or change the request.</p>` +
          rows([
            ["Reference", esc(ref)],
            ["Parts", esc(partLines(r))],
            ["Required by", esc(due)],
            ["Files", links.length ? links.map((l) => esc(l.name)).join("<br>") : "None"],
          ]) +
          `<p style="margin-top:24px">JP Fehr<br><span style="color:#5d636b">${esc(site.region)}</span></p>`,
      ),
      text: `Thanks, we have your RFQ ${ref}. We'll come back with a quote, usually within ${site.quoteTurnaround}. Reply to this email to add files or change the request.\n\n${partLines(r)}`,
    });
  } catch (e) {
    console.error("[rfq] confirmation email failed", e);
  }
  return teamResult;
}

/* ---------- Shop ---------- */
export async function notifyShop(ref: string, s: ShopInput, links: FileLink[]) {
  const pairs: [string, string | undefined][] = [
    ["Shop", `${esc(s.company)} · ${esc(s.city)}${s.employees ? ` · ${esc(s.employees)} people` : ""}`],
    ["Contact", `${esc(s.contactName)}<br><a href="mailto:${esc(s.email)}">${esc(s.email)}</a><br>${esc(s.phone)}`],
    ["Website", esc(s.website)],
    ["Processes", esc(s.processes.map(title).join(", "))],
    ["Equipment", esc(s.equipment)],
    ["Materials", esc(s.materials.join(", "))],
    ["Max part size", esc(s.envelope)],
    ["Certifications", esc([...s.certifications, s.certNotes].filter(Boolean).join(", "))],
    ["Volumes", esc(s.volumes.join(", "))],
    ["Open capacity", esc(s.capacity)],
    ["Lead time", esc(s.leadTime)],
    ["Notes", esc(s.notes)],
    ["Files", fileList(links)],
  ];
  return send({
    to: team(),
    replyTo: s.email,
    subject: `Shop application · ${s.company} (${s.city})`,
    html: shell(`Shop application ${esc(ref)}`, rows(pairs)),
    text: `Shop application ${ref}\n${s.company}, ${s.city}\n${s.contactName} <${s.email}> ${s.phone}\n\n${s.equipment}`,
  });
}
