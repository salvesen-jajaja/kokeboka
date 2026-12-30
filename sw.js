/* Appen virker uten nett: skallet og bildene caches. Data hentes alltid ferskt fra GitHub når det går. */
const CACHE = "kb-v5";
const SHELL = ["./", "index.html", "store.js", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting() });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("kb-") && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim() });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.hostname === "api.github.com") return;          // GitHub-API: aldri cache
  const isImg = /\/images\//.test(url.pathname) || url.hostname.endsWith("gstatic.com");
  if (isImg) {                                                                   // bilder og fonter: cache først
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok || r.type === "opaque") { const c = r.clone(); caches.open(CACHE).then(k => k.put(req, c)) } return r })));
    return;
  }
  e.respondWith(                                                                 // resten: nett først, cache som reserve
    fetch(req).then(r => { if (r.ok && url.origin === location.origin && !url.pathname.includes("/data/")) { const c = r.clone(); caches.open(CACHE).then(k => k.put(req, c)) } return r })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html")))
  );
});
