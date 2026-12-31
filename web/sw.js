// Always tries the website first, so people get the newest version. Falls back to
// the saved copy when offline.
const CACHE = "8bitredo";
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css", "arcade.html", "css/arcade.css", "data/gogo.json", "linux/8bitredo-setup.sh",
  "icons/icon-192.png", "icons/icon-512.png",
  ...["core/backup", "core/extras", "core/errors", "core/keytest", "core/macros", "core/padtest", "core/protocol", "core/secret", "arcade/engine", "arcade/main", "arcade/runner", "arcade/blocks", "arcade/shooter", "arcade/snake", "arcade/bricks", "core/store", "core/ultimate2", "core/webhid", "data/catalog", "data/keys",
    "data/looks", "ui/app", "ui/art", "ui/capture", "ui/dom", "ui/keytest", "ui/pad", "ui/pages", "ui/picker", "ui/pictures", "ui/state"].map((f) => `js/${f}.js`)];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request, { cache: "no-cache" });
      if (fresh.ok) await cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      const saved = await cache.match(e.request, { ignoreSearch: true })
        ?? (e.request.mode === "navigate" ? await cache.match("index.html") : null);
      if (saved) return saved;
      throw error;
    }
  })());
});
