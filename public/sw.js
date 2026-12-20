const CACHE_NAME = 'relic-next-pwa-v3';
const CORE_URLS = [
  '/',
  '/wallet',
  '/manifest.webmanifest',
  '/icon.svg',
  '/images/hero-phone-portrait.jpg',
  '/images/bento-step-lock.jpg',
  '/images/bento-step-relic.jpg',
  '/images/bento-step-settle.jpg',
  '/images/mobile-only-relic.jpg',
  '/images/closing-sky-portrait.jpg',
  '/images/horizon-beam.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(CORE_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-first for HTML navigation so Vercel deploys update cleanly, with full offline fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, copy.clone());
              cache.put(url.pathname, copy);
            });
          }
          return res;
        })
        .catch(() =>
          caches
            .match(event.request)
            .then((c) => c || caches.match(url.pathname) || caches.match('/wallet') || caches.match('/'))
        )
    );
    return;
  }

  // Next.js App Router RSC payload requests: network-first with cache fallback when offline
  if (url.searchParams.has('_rsc')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first for /_next/static/*, images, manifest, icons
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    })
  );
});
