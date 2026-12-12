import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "pp_ops";
const MAX_AGE = 60 * 60 * 24 * 14;

const secret = () => {
  const s = process.env.SESSION_SECRET ?? process.env.FILE_LINK_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
    return "dev-session-secret";
  }
  return s;
};

const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

/** Team members allowed into Ops. In development, any email works with password "dev". */
export function opsUsers() {
  return (process.env.OPS_USERS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export function checkLogin(email: string, password: string) {
  const e = email.trim().toLowerCase();
  const pw = process.env.OPS_PASSWORD;
  if (!pw) return process.env.NODE_ENV !== "production" && password === "dev" && e.includes("@");
  const a = Buffer.from(sign(password)), b = Buffer.from(sign(pw));
  return opsUsers().includes(e) && a.length === b.length && timingSafeEqual(a, b);
}

export async function startSession(email: string) {
  const payload = Buffer.from(JSON.stringify({ e: email.trim().toLowerCase(), x: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (Date.now() > x) return null;
    if (process.env.OPS_PASSWORD && !opsUsers().includes(e)) return null;
    return e as string;
  } catch {
    return null;
  }
}

/** Use at the top of every Ops page and server action. */
export async function requireOps() {
  const u = await currentUser();
  if (!u) redirect("/ops/login");
  return u;
}

export const displayName = (email: string) => {
  const n = email.split("@")[0].split(/[._-]/)[0];
  return n.charAt(0).toUpperCase() + n.slice(1);
};
