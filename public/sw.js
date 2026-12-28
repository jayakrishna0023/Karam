// Keeps the app opening with no signal, and shows notifications.
const CACHE = "sbs-6";
const SHELL = ["/", "/style.css", "/content.js", "/faces.js", "/core.js", "/store.js", "/app.js", "/character.js", "/icon-192.png", "/note-message.png", "/note-reminder.png", "/note-cheer.png", "/manifest.webmanifest", "/people/him.bin", "/people/her.bin",
  ...["skin-him", "skin-her", "body-him", "body-her", "beard", "eye", "teeth", "brows-him", "brows-her", "lash-him", "lash-her", "shirt", "shirt-n", "jacket", "jacket-n", "jeans-him", "jeans-her", "cloth-him-n", "cloth-her-n", "shoes", "boots", "hair-short", "hair-quiff", "hair-curly", "hair-long", "hair-tail", "hair-braid"].map((n) => `/people/${n}.webp`)];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== "mine").map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/people/")) return e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))); // big and unchanging: keep one copy per version
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(url.pathname.startsWith("/mine/") ? "mine" : CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
// Four kinds of notification, each with its own picture and buzz. A message buzzes like a heartbeat.
const LOOK = {
  message: { icon: "/note-message.png", badge: "/badge-message.png", vibrate: [90, 70, 90, 320, 90, 70, 90] },
  cheer: { icon: "/note-cheer.png", badge: "/badge.png", vibrate: [50, 40, 50, 40, 160] },
  todo: { icon: "/note-reminder.png", badge: "/badge.png", vibrate: [220] },
  reminder: { icon: "/note-reminder.png", badge: "/badge.png", vibrate: [220] },
};
const APPLE = /iphone|ipad|macintosh.*safari(?!.*chrome)/i.test(navigator.userAgent); // there, every push must show something
const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });
async function show(d) {
  const kind = LOOK[d.kind] ? d.kind : "reminder", data = { url: d.url || "/", kind }, options = { ...LOOK[kind], body: d.body || "", tag: d.tag, renotify: !!d.tag, data };
  if (kind === "message") {
    if (!APPLE && (await windows()).some((c) => c.visibilityState === "visible")) return; // the open app shows it itself
    const old = (await self.registration.getNotifications({ tag: d.tag }))[0];
    data.lines = [...(old?.data?.lines || []), d.body].slice(-5); options.body = data.lines.join("\n");
    data.count = (old?.data?.count || 0) + 1;
    options.actions = [{ action: "reply", type: "text", title: "Reply", placeholder: "Your message" }, { action: "love", title: "Send love" }];
    if (data.count > 1) d.title = `${d.title} (${data.count} messages)`;
    self.navigator.setAppBadge?.(data.count).catch(() => {});
  }
  await self.registration.showNotification(d.title || "Jaetha", options);
}
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* use the defaults */ }
  e.waitUntil(show(d));
});
async function openAt(url) {
  const tab = url.split("#")[1] || "today", open = (await windows())[0];
  if (!open) return self.clients.openWindow(url);
  open.postMessage({ open: tab }); return open.focus();
}
// Reply straight from the notification, without opening the app.
async function answer(body) {
  try {
    const r = await fetch("/api/note", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
    if (!r.ok) throw new Error();
  } catch { await self.registration.showNotification("Your reply wasn't sent", { ...LOOK.message, body: `Tap to open the app and try again: ${body}`, tag: "unsent", data: { url: "/#msgs", kind: "message" } }); }
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const body = e.action === "love" ? "\u2764\uFE0F" : e.action === "reply" ? (e.reply || "").trim().slice(0, 500) : "";
  e.waitUntil(body ? answer(body) : openAt(e.notification.data?.url || "/"));
});
