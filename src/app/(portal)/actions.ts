"use server";
import { redirect } from "next/navigation";
import { acceptQuote, declineQuote } from "@/lib/jobs";
import { acceptDrawingQuote, approveDrawing, declineDrawingQuote, designByApprovalToken, designByDesignerToken, postDesignMessage, requestDrawingChanges, submitDrawingQuote } from "@/lib/designs";
import { toCents } from "@/lib/money";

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

export async function acceptDrawingQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const name = str(fd, "name", 120);
  if (!name) back(`/approve/${token}`, "Please type your name to accept.");
  try {
    await acceptDrawingQuote(token, name);
  } catch (e) {
    back(`/approve/${token}`, (e as Error).message);
  }
  back(`/approve/${token}`);
}

export async function declineDrawingQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  await declineDrawingQuote(token, str(fd, "reason"));
  back(`/approve/${token}`);
}

export async function customerDesignMessageAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const text = str(fd, "text", 3000);
  const found = await designByApprovalToken(token);
  if (!found || !text) back(`/approve/${token}#messages`);
  await postDesignMessage(found!.design.jobId, "customer", text);
  back(`/approve/${token}#messages`);
}

/* ---------- designer ---------- */

export async function designerQuoteAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const cents = toCents(str(fd, "price", 20));
  const days = Number(str(fd, "days", 4));
  if (!Number.isFinite(cents) || cents <= 0) back(`/d/${token}`, "Please enter your price in dollars.");
  if (!Number.isInteger(days) || days < 1 || days > 60) back(`/d/${token}`, "Please enter the business days you need (1 to 60).");
  try {
    await submitDrawingQuote(token, { designerCents: cents, leadDays: days, note: str(fd, "note", 1000) });
  } catch (e) {
    back(`/d/${token}`, (e as Error).message);
  }
  back(`/d/${token}`);
}

export async function designerMessageAction(token: string, fd: FormData) {
  if (!TOKEN.test(token)) return;
  const text = str(fd, "text", 3000);
  const found = await designByDesignerToken(token);
  if (!found || !text) back(`/d/${token}#messages`);
  await postDesignMessage(found!.design.jobId, "designer", text);
  back(`/d/${token}#messages`);
}
