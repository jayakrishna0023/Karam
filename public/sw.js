// Keeps the app opening with no signal, and shows notifications.
const CACHE = "sbs-2";
const SHELL = ["/", "/style.css", "/content.js", "/faces.js", "/core.js", "/store.js", "/app.js", "/character.js", "/icon.svg", "/icon-192.png", "/manifest.webmanifest"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* use the defaults */ }
  e.waitUntil(self.registration.showNotification(d.title || "Side by Side", { body: d.body || "", tag: d.tag, renotify: !!d.tag, icon: "/icon-192.png", badge: "/badge.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => ws[0] ? ws[0].focus() : self.clients.openWindow("/")));
});
