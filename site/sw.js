// NT365 service worker: keeps the app available offline.
// Bump VERSION when the list of cached files changes.
const VERSION = 'nt365-v2';
const APP_FILES = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const appPath = new URL('./', self.registration.scope).pathname;
  const isApp = url.pathname === appPath || url.pathname === appPath + 'index.html';

  // Other pages (such as the calendar files) go straight to the network.
  if (req.mode === 'navigate' && !isApp) return;

  // The app page: try the network first so updates arrive, fall back to the saved copy offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('./', copy)); }
          return res;
        })
        .catch(() => caches.match('./'))
    );
    return;
  }

  // Icons and the manifest: saved copy first.
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
