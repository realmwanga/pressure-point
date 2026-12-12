"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDrop, type FileItem } from "@/components/FileDrop";
import type { UploadMode } from "@/lib/files";

/** The designer's upload: the drawing files and a note, sent back for this round. */
export function DesignUpload({ token, draftId, mode }: { token: string; draftId: string; mode: UploadMode }) {
  const router = useRouter();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending">("idle");
  const [error, setError] = useState("");
  const ready = files.filter((f) => f.status === "done" && f.pathname);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (files.some((f) => f.status === "uploading")) return setError("Hang on, files are still uploading.");
    if (!ready.length) return setError("Please add the drawing (a DXF for each part, and a PDF if you have one).");
    setState("sending");
    const res = await fetch(`/api/design/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note, files: ready.map((f) => ({ name: f.name, pathname: f.pathname, size: f.size })) }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setState("idle");
      return setError(body.error ?? "That didn't send. Please try again.");
    }
    router.refresh();
  }

  return (
    <form onSubmit={send} className="accept__box" style={{ marginTop: 24 }}>
      <h2>Send the drawing</h2>
      <p>A DXF for each part, drawn 1:1. Add a PDF with dimensions too: that's what the customer checks.</p>
      <FileDrop kind="design" draftId={draftId} mode={mode} items={files} setItems={setFiles} title="Drop the DXF and PDF here" hint="DXF · PDF · DWG · STEP" />
      <label className="field" style={{ marginTop: 16 }}>
        <span>Note for the team (optional)</span>
        <textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Assumed 1/2 inch holes, 1 inch in from each edge. Units are inches." />
      </label>
      {error && <p className="banner banner--warn" role="alert"><b>{error}</b></p>}
      <button className="btn btn--accent" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send to the team"}</button>
    </form>
  );
}
