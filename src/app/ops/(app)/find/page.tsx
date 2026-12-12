import Link from "next/link";
import { FindChat } from "@/components/ops/FindChat";
import { findEnabled } from "@/lib/find";

export const metadata = { title: "FIND" };

export default function FindPage() {
  return (
    <div className="owrap" style={{ maxWidth: 880 }}>
      <div className="ohead">
        <div>
          <p className="olabel">Assistant · reads the CRM, drafts messages, never sends anything</p>
          <h1 className="otitle">Ask FIND</h1>
        </div>
        <Link href="/ops/find/chats" className="obtn">Customer chats →</Link>
      </div>
      {!findEnabled() && <div className="next" style={{ marginBottom: 16 }}><span className="olabel">Setup</span><b>Not switched on yet</b><span>Add ANTHROPIC_API_KEY to the environment and redeploy.</span></div>}
      <FindChat />
    </div>
  );
}
