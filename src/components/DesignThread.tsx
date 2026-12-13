import type { DesignMessage } from "@/db/schema";

const who = (a: string, me: string) =>
  a === me ? "You" : a === "customer" ? "Customer" : a === "designer" ? "Designer" : "Pressure Point";
const when = (d: Date) => new Date(d).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Messages between the customer and the designer, sent through us. Works on the customer, designer and team pages. */
export function DesignThread({ messages, me, action, placeholder, buttonClass = "btn btn--ghost", hint }: {
  messages: DesignMessage[]; me: "customer" | "designer" | "team"; action: (fd: FormData) => void | Promise<void>; placeholder: string; buttonClass?: string; hint?: string;
}) {
  const mine = (a: string) => a === me || (me === "team" && a.startsWith("team:"));
  return (
    <div id="messages">
      {messages.length > 0 ? (
        <div className="dmsgs">
          {messages.map((m) => (
            <div key={m.id} className={`dmsg${mine(m.author) ? " dmsg--mine" : ""}`}>
              <small>{mine(m.author) ? "You" : who(m.author.startsWith("team:") ? "team" : m.author, me)} · {when(m.at)}</small>
              <p>{m.text}</p>
            </div>
          ))}
        </div>
      ) : hint ? <p className="muted small" style={{ margin: "6px 0 10px" }}>{hint}</p> : null}
      <form action={action} className="dmsg-form">
        <textarea name="text" className="textarea" rows={3} required maxLength={3000} placeholder={placeholder} />
        <div><button className={buttonClass}>Send message</button></div>
      </form>
    </div>
  );
}
