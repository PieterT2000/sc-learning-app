/*
 * Catechesis service worker. It is what makes the app installable and lets it
 * open without a connection. Hand-written, with no build step or library.
 *
 * What it keeps (all same-origin GET requests; nothing else is touched):
 *   - pages (the one route, "/"): network first, so a new deploy shows at once;
 *     the saved copy is used when the network fails or takes over 4 seconds.
 *   - /_next/static/*: cache first. Every file name carries a hash of its
 *     contents, so a saved copy never goes stale. The question text
 *     (lib/seed.json) and the grading dictionary are inside these scripts.
 *   - images, fonts and other files from /public: served from the saved copy
 *     while a fresh one is fetched for next time.
 *
 * What it never touches: /api/* (speech, feedback and the reading voice always
 * go to the network and are never stored), other sites, and anything that
 * isn't a GET.
 *
 * Only what has been loaded once is kept, so a screen never opened online is
 * not available offline. Speaking an answer still needs a connection.
 *
 * To drop everything users have saved, change VERSION.
 */
const VERSION = 'v1';
const PAGES = `catechesis-pages-${VERSION}`;
const ASSETS = `catechesis-assets-${VERSION}`;
const MAX_ASSETS = 250; // oldest are dropped past this, so old deploys' scripts don't pile up
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS];
      for (const name of await caches.keys()) {
        if (name.startsWith('catechesis-') && !keep.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(pageFirstFromNetwork(request, url));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(assetFromCache(request));
  } else if (isPublicFile(request, url)) {
    event.respondWith(assetThenRefresh(event, request));
  }
  // Anything else (Next's image optimiser, data requests, the worker itself) goes straight through.
});

function isPublicFile(request, url) {
  if (url.pathname === '/sw.js' || url.pathname === '/manifest.webmanifest') return false;
  if (url.pathname.startsWith('/_next/')) return false;
  return ['image', 'font', 'style', 'script', 'audio'].includes(request.destination) || /\.(?:svg|png|jpe?g|webp|woff2?|mp3)$/.test(url.pathname);
}

function storable(response) {
  return response && response.ok && response.type === 'basic';
}

async function trim(cache) {
  const keys = await cache.keys(); // oldest first
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(key);
}

async function pageFirstFromNetwork(request, url) {
  const cache = await caches.open(PAGES);
  const key = url.pathname; // "/?utm=x" and "/" are the same page
  const network = fetch(request).then((response) => {
    if (storable(response)) cache.put(key, response.clone());
    return response;
  });
  const saved = await cache.match(key);
  if (!saved) return network;
  network.catch(() => {}); // a late failure is fine: the saved copy was used
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), PAGE_TIMEOUT_MS));
  try {
    return await Promise.race([network, timeout]);
  } catch {
    return saved;
  }
}

async function assetFromCache(request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (storable(response)) {
    await cache.put(request, response.clone());
    await trim(cache);
  }
  return response;
}

async function assetThenRefresh(event, request) {
  const cache = await caches.open(ASSETS);
  const saved = await cache.match(request);
  const refresh = fetch(request).then(async (response) => {
    if (storable(response)) {
      await cache.put(request, response.clone());
      await trim(cache);
    }
    return response;
  });
  if (saved) {
    event.waitUntil(refresh.catch(() => {}));
    return saved;
  }
  return refresh;
}
