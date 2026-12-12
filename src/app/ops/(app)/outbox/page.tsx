import { notFound } from "next/navigation";
import { fmtDateTime } from "@/components/ops/bits";
import { devOutbox, mailMode } from "@/lib/mail";

export const metadata = { title: "Outbox" };

export default function Outbox() {
  if (mailMode() !== "log") notFound();
  const mails = [...devOutbox()].reverse();
  return (
    <div className="owrap">
      <div className="ohead">
        <div>
          <p className="olabel">Development only</p>
          <h1 className="otitle">Outbox</h1>
        </div>
      </div>
      <p className="osec__lead">No email provider is connected, so nothing is actually sent. Every email the platform would have sent is listed here (until the server restarts). Add a Resend API key and this page disappears.</p>
      {mails.length === 0 ? <div className="empty"><p className="muted">Nothing sent yet. Submit an RFQ to see the first emails.</p></div> : mails.map((m, i) => (
        <details key={i} className="mail" open={i === 0}>
          <summary><span className="tl__when">{fmtDateTime(m.at)}</span><b>{m.subject}</b><span className="muted small">{m.to.join(", ")}</span></summary>
          <iframe srcDoc={m.html} title={m.subject} sandbox="" />
        </details>
      ))}
    </div>
  );
}
