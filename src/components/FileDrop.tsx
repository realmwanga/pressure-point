"use client";
import { upload, uploadPresigned } from "@vercel/blob/client";
import type { UploadMode } from "@/lib/files";
import { useCallback, useId, useRef, useState } from "react";
import { extOf, fmtBytes, isAcceptedName, safeFileName } from "@/lib/filename";
import { acceptedExtensions, MAX_FILE_MB, MAX_FILES } from "@/lib/site";
import { Close } from "./Icons";

export type FileItem = {
  key: string;
  name: string;
  size: number;
  status: "uploading" | "done" | "error";
  progress: number;
  pathname?: string;
  error?: string;
};

type Props = {
  kind: "rfq" | "shops" | "design" | "qc";
  draftId: string;
  mode: UploadMode;
  items: FileItem[];
  setItems: React.Dispatch<React.SetStateAction<FileItem[]>>;
  title?: string;
  hint?: string;
  onAdd?: (key: string, file: File) => void;
  onRemove?: (key: string) => void;
};

function uploadLocal(file: File, kind: string, draftId: string, onProgress: (p: number) => void) {
  return new Promise<{ pathname: string; size: number }>((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    fd.append("draftId", draftId);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload-local");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || "{}");
      xhr.status < 300 ? resolve(body) : reject(new Error(body.error || "Upload failed"));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.send(fd);
  });
}

export function FileDrop({ kind, draftId, mode, items, setItems, title = "Drop drawings and models here", hint, onAdd, onRemove }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [notice, setNotice] = useState("");
  const id = useId();

  const patch = (key: string, p: Partial<FileItem>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...p } : it)));

  const add = useCallback(
    (files: File[]) => {
      setNotice("");
      const room = MAX_FILES - items.length;
      const rejected: string[] = [];
      const take = files.filter((f) => {
        if (!isAcceptedName(f.name)) return rejected.push(`${f.name} (type .${extOf(f.name)} not accepted)`), false;
        if (f.size > MAX_FILE_MB * 1024 * 1024) return rejected.push(`${f.name} (over ${MAX_FILE_MB} MB)`), false;
        return true;
      });
      if (take.length > room) rejected.push(`${take.length - room} file(s) over the ${MAX_FILES}-file limit`);
      if (rejected.length) setNotice(`Skipped: ${rejected.join("; ")}. Larger packages: zip them, or email us a share link.`);

      for (const file of take.slice(0, Math.max(room, 0))) {
        const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`;
        setItems((list) => [...list, { key, name: file.name, size: file.size, status: "uploading", progress: 0 }]);
        onAdd?.(key, file);
        const onProgress = (p: number) => patch(key, { progress: Math.round(p) });
        const job =
          mode !== "local"
            ? (mode === "presigned" ? uploadPresigned : upload)(
                `${kind}/${draftId}/${mode === "presigned" ? `${Math.random().toString(36).slice(2, 8)}-` : ""}${safeFileName(file.name)}`, file, {
                access: "private",
                handleUploadUrl: "/api/upload",
                multipart: file.size > 25 * 1024 * 1024,
                onUploadProgress: ({ percentage }) => onProgress(percentage),
              }).then((b) => ({ pathname: b.pathname, size: file.size }))
            : uploadLocal(file, kind, draftId, onProgress);
        job
          .then((r) => patch(key, { status: "done", progress: 100, pathname: r.pathname }))
          .catch((e: Error) => patch(key, { status: "error", error: e.message || "Upload failed" }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.length, kind, draftId, mode, onAdd],
  );

  return (
    <div className="drop-wrap">
      <label
        htmlFor={id}
        className={`drop${over ? " drop--over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(Array.from(e.dataTransfer.files)); }}
      >
        <svg className="drop__icon" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
          <path d="M8 4h20l8 8v28H8z" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M28 4v8h8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M22 32V18M16 24l6-6 6 6" fill="none" stroke="var(--accent)" strokeWidth="1.8" />
        </svg>
        <span className="drop__title">{title}</span>
        <span className="drop__sub">
          or <u>browse files</u> · up to {MAX_FILES} files, {MAX_FILE_MB} MB each
        </span>
        <span className="drop__types">{hint ?? "STEP · IGES · SLDPRT · SLDASM · DXF · DWG · PDF · ZIP · photos"}</span>
        <input
          ref={inputRef}
          id={id}
          type="file"
          multiple
          className="sr-only"
          accept={acceptedExtensions.map((e) => `.${e}`).join(",")}
          onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ""; }}
        />
      </label>
      {notice && <p className="field-err" role="status">{notice}</p>}
      {items.length > 0 && (
        <ul className="files" aria-live="polite">
          {items.map((it) => (
            <li key={it.key} className={`file file--${it.status}`}>
              <span className="file__ext">{extOf(it.name).toUpperCase()}</span>
              <span className="file__name" title={it.name}>{it.name}</span>
              <span className="file__meta">
                {it.status === "uploading" && `${it.progress}%`}
                {it.status === "done" && fmtBytes(it.size)}
                {it.status === "error" && it.error}
              </span>
              <button type="button" className="file__x" onClick={() => { setItems((l) => l.filter((x) => x.key !== it.key)); onRemove?.(it.key); }} aria-label={`Remove ${it.name}`}>
                <Close size={12} />
              </button>
              <span className="file__bar" style={{ transform: `scaleX(${it.progress / 100})` }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
