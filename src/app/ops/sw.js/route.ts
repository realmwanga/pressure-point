/**
 * Service worker for the CRM app. Keeps the last copy of every CRM page you open, so the app
 * still opens and shows jobs and shops without a connection. Changes need a connection.
 */
export const dynamic = "force-static";

const VERSION = "crm-v1";

const sw = `
const PAGES = "${VERSION}-pages";
const ASSETS = "${VERSION}-assets";
const OFFLINE = "/ops/offline";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll([OFFLINE, "/crm-icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith("${VERSION}")).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "clear") e.waitUntil(caches.delete(PAGES).then(() => caches.open(PAGES)).then((c) => c.add(OFFLINE)));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Built files never change once deployed: serve from cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/crm-icons/")) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // CRM pages: always try the network first, keep a copy, fall back to the copy when offline.
  if (req.mode === "navigate" && url.pathname.startsWith("/ops") && !url.pathname.startsWith("/ops/login") && !/\\/(csv|pdf)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok && !res.redirected) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(url.pathname + url.search, copy)); }
        return res;
      }).catch(() => caches.match(url.pathname + url.search).then((hit) => hit || caches.match(OFFLINE))),
    );
  }
});
`;

export function GET() {
  return new Response(sw, {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "Service-Worker-Allowed": "/ops" },
  });
}
