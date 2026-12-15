"use client";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * A delete button that needs two taps: the first arms it ("Tap again to delete"), the second submits.
 * Goes inside a <form action={...}>. Disarms itself after a few seconds.
 */
export function ConfirmDelete({ label = "Delete", confirm = "Tap again to delete", cls = "obtn obtn--ghost obtn--xs" }: { label?: string; confirm?: string; cls?: string }) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  if (pending) return <button className={cls} disabled>Deleting…</button>;
  return armed ? (
    <button key="confirm" type="submit" className={cls.replace("obtn--ghost", "obtn--danger")}>{confirm}</button>
  ) : (
    <button key="arm" type="button" className={cls} onClick={(e) => { e.preventDefault(); setArmed(true); }}>{label}</button>
  );
}
