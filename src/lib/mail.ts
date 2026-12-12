import "server-only";
import { Resend } from "resend";
import { site } from "./site";

export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const team = () =>
  (process.env.TEAM_EMAILS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export const mailMode = () => (process.env.RESEND_API_KEY ? "resend" : "log");

/** Every email the platform sends in development is kept here so the Ops outbox can show it. */
const g = globalThis as unknown as { __ppOutbox?: { at: string; to: string[]; subject: string; html: string }[] };
export const devOutbox = () => (g.__ppOutbox ??= []);

export async function send(m: { to: string[]; subject: string; html: string; text: string; replyTo?: string }) {
  const to = m.to.filter(Boolean);
  if (!to.length) return { mode: "skipped" as const };
  if (mailMode() === "log") {
    devOutbox().unshift({ at: new Date().toISOString(), to, subject: m.subject, html: m.html });
    devOutbox().splice(50);
    console.info(`[mail:log] to=${to.join(",")} subject="${m.subject}"`);
    return { mode: "log" as const };
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.MAIL_FROM || `${site.name} <${site.email}>`,
    to,
    subject: m.subject,
    html: m.html,
    text: m.text,
    replyTo: m.replyTo ?? (team()[0] || site.email),
  });
  if (error) throw new Error(`Resend: ${error.message}`);
  return { mode: "resend" as const };
}

/** Sends and never throws: a failed email must not fail the action that triggered it. */
export async function sendSafe(m: Parameters<typeof send>[0]) {
  try {
    return await send(m);
  } catch (e) {
    console.error("[mail] failed", m.subject, e);
    return { mode: "failed" as const };
  }
}

/* ---------- layout ---------- */
const NAVY = "#0d1b26", ORANGE = "#f17513", PAPER = "#f1efe9";

export function layout(o: { heading: string; intro?: string; body?: string; cta?: { href: string; label: string }; footer?: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:${PAPER};font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:${NAVY}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border:1px solid #d9d5cb">
<tr><td style="background:${NAVY};padding:20px 28px">
  <span style="font:700 17px/1 Helvetica,Arial,sans-serif;letter-spacing:-.01em;color:#fff">PRESSURE<span style="color:${ORANGE}">POINT</span></span>
  <span style="font:300 10px/1 Helvetica,Arial,sans-serif;letter-spacing:.28em;color:#9aa4ad;margin-left:8px">PROCUREMENT</span>
</td></tr>
<tr><td style="height:3px;background:${ORANGE}"></td></tr>
<tr><td style="padding:32px 28px 8px"><h1 style="margin:0;font:800 25px/1.15 Helvetica,Arial,sans-serif;letter-spacing:-.01em">${o.heading}</h1></td></tr>
${o.intro ? `<tr><td style="padding:10px 28px 0;font-size:15px;line-height:1.6;color:#3a4651">${o.intro}</td></tr>` : ""}
${o.body ? `<tr><td style="padding:16px 28px 0;font-size:15px;line-height:1.55">${o.body}</td></tr>` : ""}
${o.cta ? `<tr><td style="padding:24px 28px 0"><a href="${esc(o.cta.href)}" style="display:inline-block;background:${ORANGE};color:${NAVY};font:700 13px/1 Helvetica,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;text-decoration:none;padding:16px 22px">${esc(o.cta.label)} &rarr;</a></td></tr>` : ""}
<tr><td style="padding:32px 28px 28px;font-size:12.5px;line-height:1.5;color:#7a838c">${o.footer ?? `${esc(site.name)} · Laser cutting across Canada`}</td></tr>
</table></td></tr></table></body></html>`;
  return html;
}

export function table(rows: [string, string | null | undefined][]) {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid ${NAVY};margin-top:4px">` +
    rows
      .filter(([, v]) => v)
      .map(
        ([k, v]) =>
          `<tr><td valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid #e6e2d8;width:34%;font:11.5px/1.4 Menlo,monospace;text-transform:uppercase;letter-spacing:.06em;color:#6b7680">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid #e6e2d8;white-space:pre-wrap">${v}</td></tr>`,
      )
      .join("") +
    `</table>`
  );
}

export function lineTable(lines: { label: string; qty: number; unit: string; total: string }[], totals: [string, string, boolean?][]) {
  const head = `<tr>${["Item", "Qty", "Unit", "Total"].map((h, i) => `<td style="padding:8px 0;font:11px Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:#6b7680;${i ? "text-align:right" : ""}">${h}</td>`).join("")}</tr>`;
  const body = lines
    .map((l) => `<tr><td style="padding:10px 0;border-top:1px solid #e6e2d8">${esc(l.label)}</td><td style="padding:10px 0;border-top:1px solid #e6e2d8;text-align:right">${l.qty}</td><td style="padding:10px 0;border-top:1px solid #e6e2d8;text-align:right">${l.unit}</td><td style="padding:10px 0;border-top:1px solid #e6e2d8;text-align:right">${l.total}</td></tr>`)
    .join("");
  const foot = totals
    .map(([k, v, strong]) => `<tr><td colspan="3" style="padding:6px 0;text-align:right;${strong ? "font-weight:700;border-top:2px solid " + NAVY : "color:#6b7680"}">${esc(k)}</td><td style="padding:6px 0;text-align:right;${strong ? "font-weight:700;border-top:2px solid " + NAVY : ""}">${v}</td></tr>`)
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14.5px">${head}${body}${foot}</table>`;
}
