// Shows a friendly page when the installed app is opened without a connection. Nothing else: it stores
// that one page with its two fonts, and never receipts, photos, other pages or API replies.
const CACHE = "offline-v3";
const OFFLINE = "/offline.html";
const FONTS = ["/fonts/red-hat-display.woff2", "/fonts/red-hat-text.woff2"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([OFFLINE, ...FONTS].map((url) => new Request(url, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (FONTS.includes(new URL(event.request.url).pathname)) {
    event.respondWith(caches.match(event.request).then((font) => font || fetch(event.request)));
    return;
  }
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
});
