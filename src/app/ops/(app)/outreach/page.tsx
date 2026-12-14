import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Prospect, ProspectStatus } from "@/db/schema";
import { requireOps } from "@/lib/auth";
import {
  AREAS, HARD_CAP, SEGMENTS, STATUS_LABEL, conversions, draftFor, footer, getOutreachSettings, hostOf, isLive,
  outreachCounts, renderEmail, sentToday, smtpReady,
} from "@/lib/outreach";
import { approveAction, approveAllAction, backToReviewAction, markSentAction, neverAction, outcomeAction, saveSettingsAction, skipAction } from "./actions";
import { FindForm, ManualSend, SendNow, TestButton } from "./OutreachForms";

export const metadata = { title: "Outreach" };
export const dynamic = "force-dynamic";
export const maxDuration = 300; // a search runs 1 to 3 minutes; sending pauses between emails

const TABS = [
  { key: "review", label: "To review" },
  { key: "queue", label: "Ready to send" },
  { key: "sent", label: "Sent" },
  { key: "skipped", label: "Skipped" },
  { key: "settings", label: "Wording & settings" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const SENT: ProspectStatus[] = ["sent", "replied", "not_interested", "bounced", "unsubscribed"];
const date = (d: Date | null) => (d ? d.toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" }) : "");
const PILL: Partial<Record<ProspectStatus, string>> = {
  sent: "pill--t-info", replied: "pill--t-ok", not_interested: "pill--t-neutral", bounced: "pill--t-err", unsubscribed: "pill--t-warn",
};

export default async function OutreachPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireOps();
  const sp = await searchParams;
  const tab: Tab = (TABS.some((x) => x.key === sp.tab) ? sp.tab : "review") as Tab;
  const db = await getDb();
  const [s, counts, today] = await Promise.all([getOutreachSettings(), outreachCounts(), sentToday()]);
  const statuses: ProspectStatus[] = tab === "review" ? ["review"] : tab === "queue" ? ["approved"] : tab === "sent" ? SENT : tab === "skipped" ? ["skipped"] : [];
  const rows = statuses.length
    ? await db.select().from(t.prospects).where(inArray(t.prospects.status, statuses))
        .orderBy(tab === "sent" ? desc(t.prospects.sentAt) : tab === "queue" ? t.prospects.reviewedAt : desc(t.prospects.createdAt)).limit(200)
    : [];
  const conv = tab === "sent" ? await conversions(rows) : new Map<string, string>();

  const n = (k: ProspectStatus) => counts[k] ?? 0;
  const sentTotal = SENT.reduce((a, k) => a + n(k), 0);
  const blockers = [
    !s.mailingAddress.trim() && "Add your mailing address under Wording & settings. The law (CASL) requires it in every email.",
  ].filter(Boolean) as string[];

  return (
    <div className="owrap" style={{ maxWidth: 1180 }}>
      <div className="ohead">
        <div>
          <p className="olabel">Find shops and buyers in Ontario and Manitoba. You approve every email.</p>
          <h1 className="otitle">Outreach</h1>
        </div>
      </div>

      <FindForm
        segments={{ shop: SEGMENTS.shop.map(({ key, label }) => ({ key, label })), buyer: SEGMENTS.buyer.map(({ key, label }) => ({ key, label })) }}
        areas={AREAS.map((a) => `${a.city}, ${a.province}`)}
      />

      {blockers.length > 0 && (
        <div className="banner banner--warn">
          <b>Before you send anything</b>
          {blockers.map((b) => <span key={b}>{b}</span>)}
        </div>
      )}

      <div className="kpis" style={{ marginTop: 20 }}>
        <div className="kpi"><span className="kpi__k">To review</span><span className="kpi__v">{n("review")}</span><span className="kpi__s">found and checked</span></div>
        <div className="kpi"><span className="kpi__k">Ready to send</span><span className="kpi__v">{n("approved")}</span><span className="kpi__s">{s.autoSend ? `${s.dailyCap} a weekday, automatically` : "you send these yourself"}</span></div>
        <div className="kpi"><span className="kpi__k">Sent</span><span className="kpi__v">{sentTotal}</span><span className="kpi__s">{today} today</span></div>
        <div className="kpi"><span className="kpi__k">Replies</span><span className="kpi__v">{n("replied")}</span><span className="kpi__s">{n("unsubscribed")} unsubscribed · {n("bounced")} bounced</span></div>
      </div>

      <div className="otabs" style={{ marginTop: 22 }}>
        {TABS.map((x) => {
          const c = x.key === "review" ? n("review") : x.key === "queue" ? n("approved") : x.key === "sent" ? sentTotal : x.key === "skipped" ? n("skipped") : null;
          return <Link key={x.key} href={`?tab=${x.key}`} aria-current={tab === x.key ? "page" : undefined}>{x.label}{c ? ` (${c})` : ""}</Link>;
        })}
      </div>

      {tab === "review" && (
        rows.length === 0 ? (
          <Empty title="Nothing to review." text="Use “Find businesses now” above, or switch on the morning search under Wording & settings." />
        ) : (
          <>
            <div className="oreview-bar">
              <p className="small muted" style={{ margin: 0 }}>Read each one. Edit anything, then Approve. Approved emails wait in “Ready to send”.</p>
              <form action={approveAllAction}><button className="obtn obtn--ghost obtn--xs">Approve all {rows.length} as written</button></form>
            </div>
            <div className="oprospects">{rows.map((p) => <ReviewCard key={p.id} p={p} draft={p.subject && p.body ? { subject: p.subject, body: p.body } : draftFor(p, s)} foot={footer(p, s)} canTest={smtpReady()} />)}</div>
          </>
        )
      )}

      {tab === "queue" && (
        rows.length === 0 ? (
          <Empty title="Nothing waiting." text="Approved emails show up here until they're sent." />
        ) : (
          <>
            <div className="oreview-bar">
              <p className="small muted" style={{ margin: 0 }}>
                Send each one yourself: open it in Gmail or your mail app (it arrives filled in, with the unsubscribe footer), press send there, then tap “I sent it”. Weekdays 9:00 to 4:30 their time work best. Sent today: {today} of {s.dailyCap}{today >= s.dailyCap ? ": more from one mailbox risks the spam folder" : ""}.
              </p>
              {isLive() && smtpReady() && s.mailingAddress && <SendNow waiting={rows.length} cap={Math.max(0, s.dailyCap - today)} />}
            </div>
            <div className="oqueue">
              {rows.map((p) => {
                const m = renderEmail(p, s);
                return (
                  <div key={p.id} className="oqueue__row">
                    <div>
                      <b>{p.company}</b>
                      <div className="small muted">{p.segment} · {p.city}, {p.province} · <span className="oemail">{p.email}</span>{p.phone && <> · <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a></>}</div>
                      <div className="small">“{m.subject}”{p.sendError && <span className="ofind__err"> · last automatic try failed: {p.sendError}</span>}</div>
                    </div>
                    <div className="oqueue__acts">
                      <form action={markSentAction}><input type="hidden" name="id" value={p.id} /><button className="obtn obtn--xs">I sent it</button></form>
                      <form action={backToReviewAction}><input type="hidden" name="id" value={p.id} /><button className="obtn obtn--ghost obtn--xs">Back to review</button></form>
                    </div>
                    <ManualSend to={p.email} subject={m.subject} text={m.text} ready={Boolean(s.mailingAddress.trim())} />
                  </div>
                );
              })}
            </div>
          </>
        )
      )}

      {tab === "sent" && (
        rows.length === 0 ? (
          <Empty title="Nothing sent yet." text="Replies come to whichever mailbox sent the email. Mark them here so nobody gets a second email." />
        ) : (
          <div className="otable-wrap">
            <p className="small muted">Replies come to the mailbox you sent from. When someone answers, mark it here. “Not interested” and “Asked to stop” block the whole company for good.</p>
            <table className="otable">
              <thead><tr><th>Business</th><th>Sent</th><th>Status</th><th>Mark as</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.company}</b><div className="small muted">{p.kind === "shop" ? "Shop" : "Buyer"} · {p.segment} · {p.city}, {p.province} · <span className="oemail">{p.email}</span>{p.phone && <> · <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a></>}</div></td>
                    <td className="small">{date(p.sentAt)}</td>
                    <td>
                      <span className={`pill ${PILL[p.status] ?? ""}`}>{STATUS_LABEL[p.status]}</span>
                      {conv.get(p.id) && <div className="small" style={{ color: "var(--ok)", fontWeight: 600, marginTop: 4 }}>{conv.get(p.id)}</div>}
                    </td>
                    <td>
                      <form action={outcomeAction} className="omark">
                        <input type="hidden" name="id" value={p.id} />
                        {p.status === "sent" ? (
                          <>
                            <button name="status" value="replied" className="obtn obtn--ghost obtn--xs">Replied</button>
                            <button name="status" value="not_interested" className="obtn obtn--ghost obtn--xs">Not interested</button>
                            <button name="status" value="unsubscribed" className="obtn obtn--ghost obtn--xs">Asked to stop</button>
                            <button name="status" value="bounced" className="obtn obtn--ghost obtn--xs">Bounced</button>
                          </>
                        ) : p.status === "replied" ? (
                          <>
                            <button name="status" value="not_interested" className="obtn obtn--ghost obtn--xs">Not interested</button>
                            <button name="status" value="unsubscribed" className="obtn obtn--ghost obtn--xs">Asked to stop</button>
                          </>
                        ) : p.status === "bounced" ? (
                          <button name="status" value="sent" className="obtn obtn--ghost obtn--xs">Undo</button>
                        ) : null}
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "skipped" && (
        rows.length === 0 ? <Empty title="Nothing skipped." text="" /> : (
          <div className="otable-wrap">
            <table className="otable">
              <thead><tr><th>Business</th><th>Why it fit</th><th /></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><b>{p.company}</b><div className="small muted">{p.segment} · {p.city}, {p.province} · <span className="oemail">{p.email}</span></div></td>
                    <td className="small">{p.why}</td>
                    <td className="tright"><form action={backToReviewAction}><input type="hidden" name="id" value={p.id} /><button className="obtn obtn--ghost obtn--xs">Back to review</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "settings" && <SettingsForm s={s} />}
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <p className="otitle" style={{ fontSize: 26 }}>{title}</p>
      {text && <p className="muted">{text}</p>}
    </div>
  );
}

function ReviewCard({ p, draft, foot, canTest }: { p: Prospect; draft: { subject: string; body: string }; foot: { sign: string; legal: string }; canTest: boolean }) {
  const site = hostOf(p.website) ?? hostOf(p.sourceUrl);
  return (
    <article className="oprospect">
      <header className="oprospect__head">
        <div>
          <h3 className="oprospect__name">{p.company}</h3>
          <p className="small muted" style={{ margin: 0 }}>
            <span className={`pill ${p.kind === "shop" ? "pill--t-accent" : "pill--t-info"}`}>{p.kind === "shop" ? "Shop" : "Buyer"}</span>{" "}
            {p.segment} · {p.city}, {p.province}{site && <> · <a href={p.website ?? `https://${site}`} target="_blank" rel="noreferrer">{site}</a></>}
          </p>
        </div>
      </header>
      <dl className="oprospect__facts">
        <dt>To</dt><dd><span className="oemail">{p.email}</span>{p.contactName && ` · ${p.contactName}`}{p.contactRole && ` (${p.contactRole})`}</dd>
        {p.phone && <><dt>Phone</dt><dd><a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a> <span className="small muted">(call instead of emailing, or before)</span></dd></>}
        <dt>Fit</dt><dd>{p.why}</dd>
        <dt>Proof</dt>
        <dd>
          Published on <a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.sourceUrl.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)}</a>, checked {date(p.checkedAt)}
          {p.evidence && <q className="oprospect__quote">{p.evidence}</q>}
        </dd>
      </dl>
      <form action={approveAction} className="oprospect__mail">
        <input type="hidden" name="id" value={p.id} />
        <label className="field"><span>Subject</span><input name="subject" className="input" defaultValue={draft.subject} required maxLength={200} /></label>
        <label className="field"><span>Email</span><textarea name="body" className="input textarea" defaultValue={draft.body} rows={15} required /></label>
        <div className="oprospect__foot" aria-label="Added to every email">{foot.sign}{"\n\n--\n"}{foot.legal}</div>
        <div className="oprospect__actions">
          <button className="obtn obtn--accent">Approve</button>
          <button formAction={skipAction} className="obtn obtn--ghost">Skip</button>
          <button formAction={neverAction} className="obtn obtn--ghost obtn--xs" title="Skip and block this company for good">Never contact</button>
          {canTest && <span className="oprospect__test"><TestButton id={p.id} /></span>}
        </div>
      </form>
    </article>
  );
}

function SettingsForm({ s }: { s: Awaited<ReturnType<typeof getOutreachSettings>> }) {
  return (
    <form action={saveSettingsAction} className="setform" style={{ marginTop: 8 }}>
      <div className="setgroup">
        <h3>Sender</h3>
        <p>Emails come from a person, not a company. The mailing address is required by law (CASL) and goes in every email; a PO box is fine.</p>
        <div className="grid g-3">
          <label className="field"><span>Name</span><input name="senderName" className="input" defaultValue={s.senderName} required /></label>
          <label className="field"><span>Title (optional)</span><input name="senderTitle" className="input" defaultValue={s.senderTitle} /></label>
          <label className="field"><span>Mailing address</span><input name="mailingAddress" className="input" defaultValue={s.mailingAddress} placeholder="Street or PO box, city, province, postal code" /></label>
        </div>
        <p className="small">You send by hand from your own email, so no mailbox setup is needed. Automatic sending: {smtpReady() ? <b>{process.env.OUTREACH_FROM}</b> : <b>no mailbox connected</b>}{isLive() ? "" : " (and never from a preview)"}.</p>
      </div>
      <div className="setgroup">
        <h3>Automatic (optional)</h3>
        <p>Leave these off to search and send yourself. The morning search finds about 16 businesses each weekday (one shop search, one buyer search) while fewer than 30 wait for review. Sending only ever sends what a person approved.</p>
        <label className="ocheck"><input type="checkbox" name="autoFind" defaultChecked={s.autoFind} /> Search every weekday at 6 am</label>
        <label className="ocheck"><input type="checkbox" name="autoSend" defaultChecked={s.autoSend} /> Send approved emails every weekday at 10:30 am</label>
        <label className="field" style={{ maxWidth: 260 }}><span>Emails per day (max {HARD_CAP})</span><input name="dailyCap" className="input" inputMode="numeric" defaultValue={s.dailyCap} /></label>
        <p className="small">New mailbox? Start at 5 a day for the first week, 10 the second, then up to 20. Jumping straight to 20 from a new address lands in spam.</p>
      </div>
      <div className="setgroup">
        <h3>Wording</h3>
        <p>Fill-ins: {"{hello}"} (Hi Sam, / Hi there,), {"{hook}"} (the line written for each business), {"{company}"}, {"{city}"}, {"{sender}"}, {"{partners_link}"}, {"{quote_link}"}. Your name, our address, why they got it and the unsubscribe link are added under every email automatically. Changes apply to emails not yet approved.</p>
        <div className="split2">
          <div className="ogrid">
            <label className="field"><span>To shops: subject</span><input name="shopSubject" className="input" defaultValue={s.shopSubject} /></label>
            <label className="field"><span>To shops: email</span><textarea name="shopBody" className="input textarea" rows={14} defaultValue={s.shopBody} /></label>
          </div>
          <div className="ogrid">
            <label className="field"><span>To buyers: subject</span><input name="buyerSubject" className="input" defaultValue={s.buyerSubject} /></label>
            <label className="field"><span>To buyers: email</span><textarea name="buyerBody" className="input textarea" rows={14} defaultValue={s.buyerBody} /></label>
          </div>
        </div>
      </div>
      <div><button className="obtn obtn--accent">Save</button></div>
    </form>
  );
}
