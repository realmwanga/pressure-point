import { NextResponse } from "next/server";
import { unsubscribeToken } from "@/lib/outreach";

/** One-click unsubscribe from the mail app's own button (RFC 8058: a POST to the List-Unsubscribe URL). */
export async function POST(_: Request, { params }: { params: Promise<{ token: string }> }) {
  await unsubscribeToken((await params).token);
  return new NextResponse("Unsubscribed.", { status: 200 });
}

/** A plain visit (or a link scanner) only shows the page with the button: no unsubscribe on GET. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return NextResponse.redirect(new URL(`/u/${(await params).token}`, req.url));
}
