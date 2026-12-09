/* Service worker propio de /medir/: abre la app sin señal. */
const VERSION = "medir-2026.12.09-2";
const ARCHIVOS = ["./", "index.html", "medir.css", "app.js", "ble.js", "local/fp-local.js", "manifest.webmanifest", "../icons/icon-192.png", "../icons/icon-512.png", "../icons/maskable-512.png"];
try { importScripts("ps/precache.js"); } catch (e) {}
self.addEventListener("install", (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" }))))); });
self.addEventListener("activate", (e) => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith("medir-") && k !== VERSION) await caches.delete(k); await self.clients.claim(); })()); });
self.addEventListener("message", (e) => { if (e.data === "activar") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET") return;
  const url = new URL(r.url); if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = (await c.match(r, { ignoreSearch: true })) || (r.mode === "navigate" ? await c.match("index.html") : null);
    if (hit) return hit;
    try { return await fetch(r); } catch (err) { return new Response("Sin conexión", { status: 503 }); }
  })());
});
