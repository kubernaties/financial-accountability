/**
 * Service Worker — Network-first caching strategy with offline fallback.
 *
 * IMPORTANT FOR FUTURE EDITS:
 * Whenever a new CSS, JS, or asset file is added to the project, add its relative
 * path to `ASSETS` below and bump the `CACHE` version string so PWA clients refresh.
 */
const CACHE = "fin-accountability-studio-v42";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon.svg",
  "./css/base.css",
  "./css/dashboard.css",
  "./css/modals.css",
  "./css/xmas-game.css",
  "./js/app.js",
  "./js/store.js",
  "./js/engine.js",
  "./js/christmas-game.js",
  "./js/legacy-import.js",
  "./js/legacy-seed.js",
  "./js/ui/dashboard.js",
  "./js/ui/helpers.js",
  "./js/ui/money-flow.js",
  "./js/ui/missing-money.js",
  "./js/ui/expense-division.js",
  "./js/ui/calendar.js",
  "./js/ui/modal-legacy.js",
  "./js/ui/fine-cases.js",
  "./js/ui/ledger.js",
  "./js/ui/analytics.js",
  "./js/ui/archive.js",
  "./js/ui/settings.js",
  "./js/ui/personal-expense.js",
  "./js/ui/holding-pools.js",
  "./js/ui/modals.js",
  "./js/ui/modal-core.js",
  "./js/ui/modal-entries.js",
  "./js/ui/modal-cards.js",
  "./js/ui/modal-functions.js",
  "./js/ui/modal-sync.js",
  "./js/services/crypto.js",
  "./js/services/github-api.js",
  "./js/services/github-sync.js"
];

// Pre-cache core application shell on install
self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(cache => Promise.all(ASSETS.map(a => cache.add(a).catch(() => {}))))
  );
});

// Purge outdated cache buckets on activation
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first fetch handler for same-origin GET requests; falls back to cache offline
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;

  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then(res => {
        if (res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request).then(r => r || new Response("Offline", { status: 503 })))
  );
});
