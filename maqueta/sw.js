/* Maqueta FitoPulso NG: se guarda completa en el teléfono para abrirla sin señal. */
const CACHE = "fitopulso-maqueta-2026.12.08-2";
const ARCHIVOS = ["./", "index.html", "maqueta.js", "manifest.webmanifest", "../icons/icon-192.png", "../icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" }))))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith("fitopulso-maqueta") && k !== CACHE) await caches.delete(k); await self.clients.claim(); })()); });
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(CACHE); const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === "navigate" ? await c.match("index.html") : null); if (hit) return hit; try { return await fetch(r); } catch (err) { return new Response("Sin conexión", { status: 503 }); } })());
});
