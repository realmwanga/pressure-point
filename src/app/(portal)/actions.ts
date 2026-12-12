"use server";
import { redirect } from "next/navigation";
import { acceptQuote, declineQuote } from "@/lib/jobs";
import { approveDrawing, requestDrawingChanges } from "@/lib/designs";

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


/* ---------- customer drawing approval ---------- */

export async function approveDrawingAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const name = str(fd, "name", 120);
  if (!name) back(`/approve/${token}`, "Please type your name to approve.");
  if (fd.get("agree") !== "on") back(`/approve/${token}`, "Please tick the box to confirm you've checked the drawing.");
  try {
    await approveDrawing(token, name);
  } catch (e) {
    back(`/approve/${token}`, (e as Error).message);
  }
  back(`/approve/${token}`);
}

export async function drawingChangesAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const comment = str(fd, "comment", 3000);
  if (comment.length < 3) back(`/approve/${token}`, "Please tell us what to change.");
  try {
    await requestDrawingChanges(token, comment);
  } catch (e) {
    back(`/approve/${token}`, (e as Error).message);
  }
  back(`/approve/${token}`);
}
