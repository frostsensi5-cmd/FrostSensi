const CACHE_NAME = 'frost-sensi-shell-v14';
const APP_FILES = ['index.html', 'style.css', 'frost-brand.css', 'auth.css', 'theme.css', 'auth.js', 'script.js', 'manifest.json', 'favicon.svg?v=3', 'assets/frost-sensi-logo.png?v=3'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const files = APP_FILES.map(file => new URL(file, self.registration.scope).href);
    await cache.addAll(files);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('frost-sensi-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('/firebase-config.js')) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      if (request.mode === 'navigate') {
        return (await caches.match(new URL('index.html', self.registration.scope).href)) || Response.error();
      }
      return Response.error();
    }
  })());
});
