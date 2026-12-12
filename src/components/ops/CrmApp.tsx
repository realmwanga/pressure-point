"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Registers the CRM service worker and shows a strip when the device is offline. */
export function CrmApp() {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/ops/sw.js", { scope: "/ops" }).catch(() => {});
  }, []);

  // Signing out (landing on the login page) wipes saved pages from this device.
  useEffect(() => {
    if (pathname === "/ops/login") navigator.serviceWorker?.controller?.postMessage("clear");
  }, [pathname]);

  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); };
  }, []);

  if (online) return null;
  return <div className="ops-offline-bar" role="status">Offline: showing the last saved copy. Changes need a connection.</div>;
}
