import "server-only";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import imapflow from "imapflow";

/**
 * Cold emails go out from a real person's mailbox (jake@pressurepoint.ca on cPanel), never through Resend.
 * We send over SMTP, then save a copy in the mailbox's Sent folder over IMAP, so the email and any reply
 * live in Jake's own mail exactly as if he had sent it from his mail app.
 *
 * Env: OUTREACH_MAIL_HOST (e.g. mail.pressurepoint.ca), OUTREACH_MAIL_USER (jake@pressurepoint.ca),
 * OUTREACH_MAIL_PASSWORD. Optional: OUTREACH_SMTP_PORT (465), OUTREACH_IMAP_PORT (993), OUTREACH_SENT_FOLDER,
 * OUTREACH_MAIL_TLS_INSECURE=1 (accept the host's self-signed certificate).
 */
const cfg = () => ({
  host: process.env.OUTREACH_MAIL_HOST?.trim() ?? "",
  user: process.env.OUTREACH_MAIL_USER?.trim() ?? "",
  pass: process.env.OUTREACH_MAIL_PASSWORD ?? "",
  smtpPort: Number(process.env.OUTREACH_SMTP_PORT) || 465,
  imapPort: Number(process.env.OUTREACH_IMAP_PORT) || 993,
  sentFolder: process.env.OUTREACH_SENT_FOLDER?.trim() || "",
  // Still encrypted, but accepts a certificate that isn't valid for the host (cPanel's self-signed one).
  // Only for when AutoSSL can't cover mail.<domain>; a valid certificate is better.
  tls: process.env.OUTREACH_MAIL_TLS_INSECURE === "1" ? { rejectUnauthorized: false } : undefined,
});

export const mailboxReady = () => {
  const c = cfg();
  return Boolean(c.host && c.user && c.pass);
};
export const mailboxAddress = () => cfg().user;

export type Outgoing = { fromName: string; to: string; subject: string; text: string; html: string; headers?: Record<string, string> };
export type SendResult = { messageId: string; savedTo: string | null; saveError?: string };

function friendly(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/auth|535|534|credentials|login/i.test(m)) return "The mailbox refused the password. Check OUTREACH_MAIL_USER and OUTREACH_MAIL_PASSWORD in Vercel.";
  if (/self[- ]signed|certificate|CERT_|altnames/i.test(m)) return "The mail server's security certificate isn't valid for OUTREACH_MAIL_HOST. Run AutoSSL in cPanel for mail.pressurepoint.ca, or set OUTREACH_MAIL_TLS_INSECURE=1 in Vercel.";
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(m)) return "Couldn't find the mail server. Check OUTREACH_MAIL_HOST in Vercel.";
  if (/ETIMEDOUT|ECONNREFUSED|ECONNRESET|timeout/i.test(m)) return "Couldn't reach the mail server. Try again in a minute.";
  return m.slice(0, 300);
}

/** Pick the Sent folder: the one the server marks as Sent, else the usual cPanel/Dovecot names. */
async function sentPath(client: InstanceType<typeof imapflow.ImapFlow>, wanted: string) {
  if (wanted) return wanted;
  const list = await client.list();
  const marked = list.find((f) => f.specialUse === "\\Sent");
  if (marked) return marked.path;
  const named = list.find((f) => /^(INBOX[./])?Sent( Items| Messages)?$/i.test(f.path));
  return named?.path ?? "INBOX.Sent";
}

/** Send one email from the outreach mailbox and file a copy in its Sent folder. Throws a readable error if the send fails. */
export async function sendFromMailbox(m: Outgoing): Promise<SendResult> {
  const c = cfg();
  if (!mailboxReady()) throw new Error("No mailbox is connected yet (OUTREACH_MAIL_HOST, OUTREACH_MAIL_USER, OUTREACH_MAIL_PASSWORD).");
  const from = { name: m.fromName.replace(/["<>]/g, ""), address: c.user };
  const raw = await new MailComposer({ from, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: m.headers, date: new Date() }).compile().build();
  const messageId = /^Message-ID:\s*(<[^>]+>)/im.exec(raw.toString("utf8", 0, 4000))?.[1] ?? "";

  const tx = nodemailer.createTransport({
    host: c.host, port: c.smtpPort, secure: c.smtpPort === 465, auth: { user: c.user, pass: c.pass }, tls: c.tls,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
  try {
    await tx.sendMail({ envelope: { from: c.user, to: [m.to] }, raw });
  } catch (e) {
    throw new Error(friendly(e));
  } finally {
    tx.close();
  }

  // The email is out. Filing the copy is best effort: a failure here must not make anyone send it twice.
  const client = new imapflow.ImapFlow({ host: c.host, port: c.imapPort, secure: true, auth: { user: c.user, pass: c.pass }, tls: c.tls, logger: false, connectionTimeout: 15_000 });
  try {
    await client.connect();
    const path = await sentPath(client, c.sentFolder);
    await client.append(path, raw, ["\\Seen"]);
    return { messageId, savedTo: path };
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    return { messageId, savedTo: null, saveError: /auth|login|credentials/i.test(why) ? "the mailbox refused the password for IMAP" : /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|timeout/i.test(why) ? "couldn't reach the IMAP server (port 993)" : why.slice(0, 200) };
  } finally {
    await client.logout().catch(() => {});
  }
}
