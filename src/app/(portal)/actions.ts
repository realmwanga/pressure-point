"use server";
import { redirect } from "next/navigation";
import { acceptQuote, declineQuote } from "@/lib/jobs";

/**
 * Actions for the no-login pages. The token in the URL is the only credential,
 * so every action re-reads the record by token and checks its state itself.
 */
const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
const back = (path: string, e?: string) => redirect(e ? `${path}?e=${encodeURIComponent(e)}` : path);

/* ---------- customer quote ---------- */

export async function acceptQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const name = str(fd, "name", 120);
  const po = str(fd, "po", 60);
  if (!name) back(`/q/${token}`, "Please type your name to accept.");
  if (fd.get("agree") !== "on") back(`/q/${token}`, "Please tick the box to confirm the files and terms.");
  try {
    await acceptQuote(token, { name, po });
  } catch (e) {
    back(`/q/${token}`, (e as Error).message);
  }
  back(`/q/${token}`);
}

export async function declineQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  await declineQuote(token, str(fd, "reason"));
  back(`/q/${token}`);
}

