const CACHE_NAME = 'gco-app-v40';
const SHELL_ASSETS = [
  './',
  './index.html',
  './style.css?v=20261222a',
  './qrcode.min.js?v=20261222a',
  './app.js?v=20261222a',
  './style.css',
  './qrcode.min.js',
  './app.js',
  './manifest.json',
  '../img/logo.png',
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS).catch(function () {
        return Promise.resolve();
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (k) {
          if (k !== CACHE_NAME) return caches.delete(k);
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;

  // Never intercept cross-origin Apps Script redirects (localStorage handles offline data cache)
  if (url.indexOf(self.location.origin) === 0) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then(function (response) {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(event.request, clone);
            });
          }
          return response;
        })
        .catch(function () {
          return caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
            return cached || Response.error();
          });
        })
    );
  }
});
