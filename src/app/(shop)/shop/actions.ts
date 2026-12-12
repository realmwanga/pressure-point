"use server";
import { redirect } from "next/navigation";
import { setAvailability } from "@/lib/shops";

export async function availabilityAction(token: string, fd: FormData) {
  await setAvailability(token, fd.get("available") === "yes");
  redirect(`/shop/${token}`);
}
