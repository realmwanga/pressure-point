"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDrop, type FileItem } from "@/components/FileDrop";
import type { UploadMode } from "@/lib/files";

/** Upload a finished drawing (DXF or PDF) straight onto a job at the drawing stage: used by the customer and by the team. */
export function DrawingUpload({ jobToken, draftId, mode, asTeam = false, compact = false }: { jobToken: string; draftId: string; mode: UploadMode; asTeam?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = files.filter((f) => f.status === "done" && f.pathname);

  async function send() {
    setError("");
    if (files.some((f) => f.status === "uploading")) return setError("Hang on, the file is still uploading.");
    if (!ready.length) return setError("Add a DXF or PDF first.");
    setBusy(true);
    const res = await fetch(`/api/drawing/${jobToken}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asTeam, files: ready.map((f) => ({ name: f.name, pathname: f.pathname, size: f.size })) }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "That didn't send. Please try again.");
    router.refresh();
  }

  return (
    <div className="dupload">
      <FileDrop kind="rfq" draftId={draftId} mode={mode} items={files} setItems={setFiles}
        title={compact ? "Drop the DXF or PDF here" : "Drop your DXF or PDF drawing here"} hint="DXF · PDF · DWG" />
      {error && <p className="dupload__err" role="alert">{error}</p>}
      <button type="button" className={asTeam ? "obtn obtn--accent" : "btn btn--accent"} disabled={busy || !ready.length} onClick={send} style={{ marginTop: 10 }}>
        {busy ? "Sending…" : asTeam ? "Use this drawing" : "Send my drawing"}
      </button>
    </div>
  );
}
