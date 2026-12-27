/* KeyDrift v4.2.0 Service Worker — Safe Non-Disruptive Offline Updates
   - NEVER calls skipWaiting() inside install (never force-reloads mid-typing!).
   - Activates new version ONLY when user confirms Reload (or next natural tab restart).
   - Network-first for HTML, JS & CSS so stale/mismatched assets never mix.
   - Cache-first for static image/icon assets.
   - NEVER touches localStorage or Supabase auth sessions. */
'use strict';

const CACHE_NAME = 'keydrift-cache-v4.2.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './privacy.html',
  './terms.html',
  './community.html',
  './manifest.json',
  './config/supabase-config.js',
  './css/style.css',
  './css/themes-studio.css',
  './css/components.css',
  './css/responsive.css',
  './js/device.js',
  './js/data.js',
  './js/vehicles.js',
  './js/storage.js',
  './js/supabase-client.js',
  './js/sound.js',
  './js/settings.js',
  './js/statistics.js',
  './js/celebration.js',
  './js/race-engine.js',
  './js/typing-engine.js',
  './js/leaderboard.js',
  './js/multiplayer.js',
  './js/app.js',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(CORE_ASSETS.map((url) => cache.add(url)))
    )
    // Intentionally NO self.skipWaiting() here so active typing tests are never interrupted!
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('keydrift-cache-') && k !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isCodeOrDoc =
    req.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('manifest.json');

  // Network-first for HTML/JS/CSS: ensures fresh matching version online, offline cache fallback
  if (isCodeOrDoc) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            const key = req.mode === 'navigate' ? './index.html' : req;
            caches.open(CACHE_NAME).then((c) => c.put(key, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html').then((ix) => ix || caches.match('./offline.html')) : undefined))
        )
    );
    return;
  }

  // Static images/icons: cache-first with background revalidation
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
