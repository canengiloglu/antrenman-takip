/* Service worker: tüm dosyaları önbelleğe alır, çevrimdışı çalışır.
 * Bir dosya değişince CACHE sürümünü artır (README'ye bak), yoksa telefon eski sürümü gösterir. */
// Aynı adreste (origin) başka uygulamalar da yayınlanır; yalnız PREFIX'li kendi önbellekleri silinir.
var PREFIX = 'glowup-tracker-';
var CACHE = PREFIX + 'v3';
var FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './logic.js',
  './program.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(e.request).catch(function () {
      if (e.request.mode === 'navigate') return caches.match('./index.html');
    });
  }));
});
