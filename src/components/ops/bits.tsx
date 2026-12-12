import type { JobStatus } from "@/db/schema";
import { statusLabel } from "@/lib/status";

export function StatusPill({ status }: { status: JobStatus | string }) {
  return <span className={`pill pill--${status}`}>{statusLabel(status as JobStatus)}</span>;
}

export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "err" | "accent" | "info"; children: React.ReactNode }) {
  return <span className={`pill pill--t-${tone}`}>{children}</span>;
}

const rtf = new Intl.RelativeTimeFormat("en-CA", { numeric: "auto" });
export function ago(d: Date | string | null | undefined) {
  if (!d) return "";
  const ms = new Date(d).getTime() - Date.now();
  const m = Math.round(ms / 60000);
  if (Math.abs(m) < 60) return rtf.format(m, "minute");
  const h = Math.round(m / 60);
  if (Math.abs(h) < 24) return rtf.format(h, "hour");
  return rtf.format(Math.round(h / 24), "day");
}

export function daysUntil(iso: string | null) {
  if (!iso) return null;
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" }) + "T00:00:00");
  return Math.round((new Date(iso + "T00:00:00").getTime() - today.getTime()) / 86400000);
}

export function Due({ iso, flexible }: { iso: string | null; flexible?: boolean }) {
  const d = daysUntil(iso);
  if (d === null) return <span className="due">{flexible ? "Flexible" : "—"}</span>;
  const tone = d < 0 ? "err" : d <= 5 ? "warn" : "";
  return (
    <span className={`due due--${tone}`} title={iso!}>
      {d < 0 ? `${-d}d late` : d === 0 ? "Due today" : `${d}d`} <i>{iso!.slice(5)}</i>
    </span>
  );
}

export const fmtDateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
