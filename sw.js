// Bump VERSION on every upload so phones fetch the new app.
const VERSION = "gt-2.12";
const CORE = ["./", "index.html", "manifest.json", "icon-180.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      // Only GymTracker's own old caches ("gt-…"): other apps on spacetuna8.github.io share this cache storage.
      .then(keys => Promise.all(keys.filter(k => k.startsWith("gt-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // App page: the cached copy opens at once, so weak gym signal never delays launch. The page is also fetched
  // in the background and stored, so a new upload shows on the launch after next. The network is waited for
  // only when nothing is cached yet (first launch, or iOS cleared storage).
  if (req.mode === "navigate") {
    // Skip the browser's HTTP cache (GitHub Pages holds pages ~10 min) so the stored copy is the newest upload.
    const fetched = fetch(req.url, { cache: "no-cache", credentials: "same-origin" });
    // Keep the worker alive until the fresh page is stored (copy taken before the page is handed over).
    // Server errors (e.g. GitHub Pages 404/5xx during a deploy) are never stored.
    e.waitUntil(fetched.then(res => {
      if (res.ok) { const copy = res.clone(); return caches.open(VERSION).then(c => c.put("index.html", copy)); }
    }).catch(() => {}));
    e.respondWith(
      caches.match("index.html")
        .then(c => c || fetched)
        // Offline with nothing cached: a readable message instead of a failed load.
        .catch(() => new Response("GymTracker is offline and not cached yet. Open it once with signal.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }))
    );
    return;
  }

  // Everything else (icons, fonts, React from unpkg): cache first.
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});
