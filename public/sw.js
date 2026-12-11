const CACHE_NAME = 'pathora-shell-v4';
const STATIC_URLS = [
  '/',
  '/dashboard',
  '/reports',
  '/reports/new',
  '/settings',
  '/settings/tests',
  '/settings/users',
  '/admin',
  '/admin/labs',
  '/admin/users',
  '/admin/admins',
  '/icon.svg',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        STATIC_URLS.map(async (url) => {
          try {
            const res = await fetch(url);
            if (res.ok && !res.redirected) {
              await cache.put(url, res);
            }
          } catch {
            // Ignore transient cache misses during install
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Network-first for HTML navigation, falling back safely to cached routes when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              void cache.put(request, copy);
              if (url.search && url.pathname === '/reports/new') {
                void cache.put('/reports/new', res.clone());
              }
            });
          }
          return res;
        })
        .catch(async () => {
          const exact = await caches.match(request);
          if (exact) return exact;
          if (url.pathname === '/login') {
            const rootShell = await caches.match('/');
            if (rootShell) return rootShell;
          }
          if (url.pathname === '/reports/new') {
            const newShell = await caches.match('/reports/new', { ignoreSearch: true });
            if (newShell) return newShell;
          }
          if (url.pathname.startsWith('/reports/')) {
            const reportsShell = await caches.match('/reports');
            if (reportsShell) return reportsShell;
          }
          return (
            (await caches.match('/dashboard')) ||
            (await caches.match('/')) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Stale-while-revalidate for JS/CSS/static assets and RSC payloads
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || fetchPromise;
    })
  );
});
