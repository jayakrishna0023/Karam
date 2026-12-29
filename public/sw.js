// Keeps the app opening with no signal, and shows notifications.
const CACHE = "sbs-15";
const SHELL = ["/", "/style.css", "/content.js", "/faces.js", "/core.js", "/store.js", "/app.js", "/character.js", "/icon.svg", "/hello-jai.png", "/hello-swee.png", "/walk.webp", "/walk-still.webp", "/sound-buzz.mp3", "/sound-message.mp3", "/sound-reminder.mp3", "/sound-cheer.mp3", "/icon-192.png", "/note-message.png", "/note-reminder.png", "/note-cheer.png", "/manifest.webmanifest"];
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
// Four kinds of notification, each with its own picture and buzz.
const LOOK = {
  buzz: { icon: "/note-cheer.png", badge: "/badge-message.png", vibrate: [500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 900], requireInteraction: true },
  message: { icon: "/note-message.png", badge: "/badge-message.png", vibrate: [80, 50, 80, 50, 120, 80, 260] },
  cheer: { icon: "/note-cheer.png", badge: "/badge.png", vibrate: [50, 60, 50, 60, 50, 60, 50, 60, 50, 60, 300] },
  todo: { icon: "/note-reminder.png", badge: "/badge.png", vibrate: [300, 300, 300] },
  reminder: { icon: "/note-reminder.png", badge: "/badge.png", vibrate: [300, 300, 300] },
};
const APPLE = /iphone|ipad|macintosh.*safari(?!.*chrome)/i.test(navigator.userAgent); // there, every push must show something
const post = async (route, body) => { const r = await fetch(`/api/${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(); };
const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });
// Asks the open app whether the chat is on screen. No answer means no, so a frozen app never swallows a message.
async function readingChat() {
  const open = (await windows()).filter((c) => c.visibilityState === "visible");
  return (await Promise.all(open.map((c) => new Promise((done) => {
    const line = new MessageChannel(); line.port1.onmessage = (e) => done(e.data === true); setTimeout(done, 700, false);
    c.postMessage({ reading: true }, [line.port2]);
  })))).includes(true);
}
async function show(d) {
  const kind = LOOK[d.kind] ? d.kind : "reminder", data = { url: d.url || "/", kind }, options = { ...LOOK[kind], body: d.body || "", tag: d.tag, renotify: !!d.tag, data };
  if (kind === "message") {
    if (!APPLE && await readingChat()) return; // it's already on screen
    const old = (await self.registration.getNotifications({ tag: d.tag }))[0];
    data.lines = [...(old?.data?.lines || []), d.body].slice(-5); options.body = data.lines.join("\n");
    data.count = (old?.data?.count || 0) + 1;
    options.actions = [{ action: "reply", type: "text", title: "Reply", placeholder: "Your message" }, { action: "love", title: "Send love" }];
    if (data.count > 1) d.title = `${d.title} (${data.count} messages)`;
    self.navigator.setAppBadge?.(data.count).catch(() => {});
  }
  if (kind === "buzz") {
    data.id = d.id; options.actions = [{ action: "back", title: "Buzz back" }, { action: "love", title: "Send love" }];
    if (!d.tag.includes("~")) post("buzz/got", { id: d.id }).catch(() => {}); // lets the sender know it arrived; the Android app confirms for itself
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
  try { await post("note", { body }); } catch { await self.registration.showNotification("Your reply wasn't sent", { ...LOOK.message, body: `Tap to open the app and try again: ${body}`, tag: "unsent", data: { url: "/#msgs", kind: "message" } }); }
}
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const { kind, id } = e.notification.data || {};
  if (kind === "buzz") e.waitUntil(post("buzz/seen", { id }).catch(() => {}));
  if (e.action === "back") return e.waitUntil(post("buzz", { kind: 6 }).catch(() => openAt("/#today")));
  const body = e.action === "love" ? "\u2764\uFE0F" : e.action === "reply" ? (e.reply || "").trim().slice(0, 500) : "";
  e.waitUntil(body ? answer(body) : openAt(e.notification.data?.url || "/"));
});
