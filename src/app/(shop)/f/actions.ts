"use server";
import { revalidatePath } from "next/cache";
import type { QcPhotoStage } from "@/db/schema";
import { addPhoto, addReading, floorReport, setLocation } from "@/lib/qc";

/**
 * Shop-floor QC actions. The floor link token is the only credential: every action
 * re-reads the job by token and checks it is still open (see lib/qc.ts).
 */
type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (e: unknown) => ({ ok: false as const, error: (e as Error).message || "That didn't save. Try again." });

export async function readingAction(token: string, v: { checkId: string; sample: number; value: number; name: string }): Promise<Res<{ result: string; holdId: string | null }>> {
  try {
    const r = await addReading(token, v);
    revalidatePath(`/f/${token}`);
    return { ok: true, ...r };
  } catch (e) { return fail(e); }
}

export async function reportAction(token: string, v: { holdId?: string | null; problem: string; name: string }): Promise<Res> {
  try {
    await floorReport(token, v);
    revalidatePath(`/f/${token}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function photoAction(token: string, v: { stage: QcPhotoStage; name: string; pathname: string; size: number; by: string }): Promise<Res> {
  try {
    await addPhoto(token, v);
    revalidatePath(`/f/${token}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function locationAction(token: string, v: { location: string; name: string }): Promise<Res> {
  try {
    await setLocation(token, v.location, v.name);
    revalidatePath(`/f/${token}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}
