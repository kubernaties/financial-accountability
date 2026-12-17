const CACHE_NAME = 'fa-full-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './css/base.css',
  './css/dashboard.css',
  './js/store.js',
  './js/engine.js',
  './js/ui/verify.js',
  './js/ui/main-income.js',
  './js/ui/fine-cases.js',
  './js/ui/other-pools.js',
  './js/ui/principal-routing.js',
  './js/ui/history.js',
  './js/ui/calendar.js',
  './js/app.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
