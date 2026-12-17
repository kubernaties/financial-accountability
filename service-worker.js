const CACHE_NAME = 'fa-college-v5';
const ASSETS = [
  './', './index.html', './manifest.json', './icons/icon.svg',
  './css/base.css', './css/dashboard.css',
  './js/store.js', './js/engine.js',
  './js/ui/verify.js', './js/ui/overview.js',
  './js/ui/main-income.js', './js/ui/fine-cases.js',
  './js/ui/temporary-events.js', './js/ui/personal-expense.js',
  './js/ui/principal-routing.js', './js/ui/history.js',
  './js/ui/calendar.js', './js/app.js'
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS))));
self.addEventListener('fetch', (e) => e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))));
