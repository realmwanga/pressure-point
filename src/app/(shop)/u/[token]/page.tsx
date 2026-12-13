import { ShopTop } from "@/components/shop/ShopTop";
import { getDb, schema as t } from "@/db";
import { eq } from "drizzle-orm";
import { site } from "@/lib/site";
import { unsubscribeAction } from "./actions";

export const metadata = { title: "Unsubscribe" };

export default async function Unsubscribe({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  const db = await getDb();
  const p = await db.query.prospects.findFirst({ where: eq(t.prospects.token, token), columns: { email: true, status: true } });
  const off = done || p?.status === "unsubscribed";
  return (
    <>
      <ShopTop />
      <main className="sx__main">
        {!p ? (
          <>
            <h1 className="sx-h">Link not found.</h1>
            <p className="sx-lead">Email <a href={`mailto:${site.email}?subject=unsubscribe`}>{site.email}</a> and we&rsquo;ll take you off our list.</p>
          </>
        ) : off ? (
          <>
            <p className="sx-kicker">Done</p>
            <h1 className="sx-h">You won&rsquo;t hear from us again.</h1>
            <p className="sx-lead">{p.email} and your company are off our outreach list. Sorry for the bother.</p>
          </>
        ) : (
          <>
            <p className="sx-kicker">Unsubscribe</p>
            <h1 className="sx-h">Stop emails from {site.shortName}?</h1>
            <p className="sx-lead">We&rsquo;ll stop emailing {p.email} and anyone else at your company.</p>
            <form action={unsubscribeAction} className="sx-actions">
              <input type="hidden" name="token" value={token} />
              <button className="btn btn--accent btn--lg" type="submit">Yes, unsubscribe me</button>
            </form>
          </>
        )}
      </main>
    </>
  );
}
