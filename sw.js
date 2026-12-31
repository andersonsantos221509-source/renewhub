const CACHE_NAME = 'renewhub-v21';
const CORE_SHELL = [
  './',
  './index.html',
  './styles.css',
  './map.css',
  './map-mobile.css',
  './consultor-mobile.css',
  './animations.css',
  './logo.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './og-image.svg',
  './manifest.webmanifest',
  './app.js',
  './map-mobile.js',
  './consultor-mobile.js',
  './pwa-register.js',
  './data/benchmarks.js',
  './simulador.html',
  './simulador.js',
  './simulador-24h.js',
  './brazil-resources.js',
  './brazil-resources.css',
  './data/brazil-energy.js',
  './vendor/minisearch-7.3.0.js',
  './vendor/uplot-1.6.32.min.js',
  './vendor/uplot-1.6.32.min.css',
  './library.js',
  './library.css',
  './data/catalog.js',
  './ai-assistant.js',
  './conta-energia.html',
  './conta-energia.css',
  './conta-energia.js',
  './bill-estimator.js',
  './biblioteca.html',
  './materiais.html',
  './placas-solares.html',
  './geradores-eolicos.html',
  './inversores.html',
  './baterias.html',
  './inversores-baterias.html',
  './estruturas.html',
  './estruturas-protecoes.html',
  './fios-cabos.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_SHELL.map((asset) =>
            fetch(new Request(asset, { cache: 'reload' }))
              .then((response) => {
                if (response && response.ok && response.status === 200 && response.type === 'basic') {
                  return cache.put(asset, response);
                }
                return undefined;
              })
              .catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone))
            .catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Recurso indisponível offline.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
      )
  );
});
