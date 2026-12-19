/* ScholarBuddy service worker: makes the app work offline and shows deadline reminders.
   Bump VERSION whenever you change the list of files below. */
const VERSION = "sb-v1";
const FILES = ["./", "index.html", "app.js", "styles.css", "data/scholarships.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"];
const REMINDERS = "sb-reminders"; // the page keeps upcoming deadlines here as reminders.json

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== REMINDERS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Serve from cache right away, then refresh the cache from the network for next time.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => { if (res.ok || res.type === "opaque") cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    if (hit) { e.waitUntil(net); return hit; }
    return net;
  }));
});

// Daily check while the app is installed (Chrome and Edge only; other browsers remind when the app is opened).
self.addEventListener("periodicsync", e => {
  if (e.tag === "deadlines") e.waitUntil(remind());
});

async function remind() {
  const res = await (await caches.open(REMINDERS)).match("reminders.json");
  if (!res) return;
  const { items = [] } = await res.json();
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const x of items) {
    const [y, m, d] = x.date.split("-").map(Number);
    const days = Math.round((new Date(y, m - 1, d) - today) / 864e5);
    if (days === 7 || days === 1 || days === 0) {
      await self.registration.showNotification(days ? `${x.title} is due in ${days} day${days === 1 ? "" : "s"}` : `${x.title} is due today`, { body: "Open ScholarBuddy to finish it.", tag: x.id + "-" + days, icon: "icons/icon-192.png" });
    }
  }
}

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(list => list.length ? list[0].focus() : self.clients.openWindow("./#home")));
});
