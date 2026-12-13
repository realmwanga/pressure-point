"use server";
import { redirect } from "next/navigation";
import { unsubscribeToken } from "@/lib/outreach";

export async function unsubscribeAction(fd: FormData) {
  const token = String(fd.get("token") ?? "").slice(0, 80);
  await unsubscribeToken(token);
  redirect(`/u/${encodeURIComponent(token)}?done=1`);
}
