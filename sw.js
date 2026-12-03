/* Моша service worker — cache-first assets, network-first navigation, never caches errors */
const C = "mosha-v2";
const CORE = ["./", "index.html", "peerjs.min.js", "manifest.json",
  "icon-192.png", "icon-512.png", "icon-maskable-192.png", "icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(C);
    await Promise.all(CORE.map(async u => {
      try {
        const r = await fetch(new Request(u, { cache: "reload" }));
        if (r && r.ok && r.status === 200 && r.type === "basic") await c.put(u, r);
      } catch (_) { /* a missing optional file must never break the install */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.indexOf("/mosha-game/") !== 0) return;

  // navigations: try network, keep a good copy, fall back to the cached shell
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r && r.ok) {
          const c = await caches.open(C);
          c.put("index.html", r.clone()).catch(() => {});
          return r;
        }
        throw new Error("bad status " + r.status);
      } catch (_) {
        return (await caches.match("index.html")) || (await caches.match("./")) ||
          new Response("<!doctype html><meta charset=utf-8><title>Моша</title><body style='background:#05060f;color:#e8f0ff;font-family:system-ui;text-align:center;padding:40px'>محتاج نت مرة واحدة عشان اللعبة تحمّل.</body>",
            { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
      }
    })());
    return;
  }

  // assets: cache first, then network; only store successful responses
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && r.ok && r.type === "basic") {
        const c = await caches.open(C);
        c.put(req, r.clone()).catch(() => {});
      }
      return r;
    } catch (_) {
      return new Response("", { status: 504, statusText: "offline" });
    }
  })());
});
