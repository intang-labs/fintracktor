/* Offline support for the studio and every app in it, with no build step.
   Bump VERSION to drop every cached response from an older release. */
const VERSION = 'v5';
const CACHE = `studio-${VERSION}`;
const SHELL = [
  '/', '/index.html', '/studio.css', '/studio.js', '/manifest.webmanifest',
  '/shared/clear-ui.css', '/shared/store.js', '/shared/converter.js', '/shared/converter.css', '/shared/backup.js',
  '/fintracktor/', '/fintracktor/index.html', '/fintracktor/styles.css', '/fintracktor/app.js',
  '/trips/', '/trips/index.html', '/trips/trips.css', '/trips/seed.js', '/trips/app.js',
  '/convert/', '/convert/index.html', '/convert/convert.css', '/convert/convert.js',
  '/bookings/', '/bookings/index.html', '/bookings/bookings.css', '/bookings/bookings.js',
  '/icons/studio-192.png', '/icons/studio-512.png', '/icons/studio.svg', '/icons/studio-touch.png',
  '/icons/favicon.svg', '/icons/icon-192.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

/* A navigation is cached under its page, not its URL: /trips/?x and /trips/
   are the same document, and each app has its own index.html. */
function keyFor(request) {
  if (request.mode !== 'navigate') return request;
  const path = new URL(request.url).pathname;
  return path.endsWith('/') ? path + 'index.html' : path;
}

/* The network decides what the code is; the cache is the offline fallback. */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const key = keyFor(request);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(key, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(key, { ignoreSearch: true })) || Response.error();
  }
}

/* Only for responses that cannot go stale in a way that matters. */
async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh.ok) (await caches.open(CACHE)).put(request, fresh.clone());
  return fresh;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  // Icons change only by changing name, so the cache is safe to trust.
  // Everything else is markup, code or styling, and serving a cached copy of
  // those pins an installed app to whatever shipped first: new HTML would run
  // against old JavaScript, which is how the Add/Total switch arrived dead.
  e.respondWith(url.pathname.startsWith('/icons/') ? cacheFirst(request) : networkFirst(request));
});
