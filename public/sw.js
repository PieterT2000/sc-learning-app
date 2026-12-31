/*
 * Catechesis service worker. It is what makes the app installable and lets it
 * open without a connection. Hand-written, with no build step or library.
 *
 * What it keeps (all same-origin GET requests; nothing else is touched):
 *   - pages: network first, so a new deploy shows at once; the saved copy is used
 *     at once with no connection, and when the network fails or takes over 2 seconds.
 *   - /_next/static/*: cache first. Every file name carries a hash of its
 *     contents, so a saved copy never goes stale. The question text
 *     (lib/seed.json) and the grading dictionary are inside these scripts.
 *   - /voice/*: the recorded lines, cache first, in a cache of their own. A changed line has a new file name.
 *   - images, fonts and other files from /public: served from the saved copy
 *     while a fresh one is fetched for next time.
 *
 * What it never touches: /api/* (speech-to-text and lines read live always go to
 * the network and are never stored), other sites, and anything that
 * isn't a GET.
 *
 * Once a page has loaded, it sends the list of files it runs on, with every
 * screen and the proof texts (components/RegisterServiceWorker.tsx). They are all
 * saved, and only then does that page replace the saved one: a connection lost
 * just after a deploy leaves the older version whole. So one visit online is
 * enough to use the app offline. Speaking an answer still needs a connection.
 *
 * To drop everything users have saved, change VERSION. To drop only the recordings, change VOICE.
 */
const VERSION = 'v1';
const PAGES = `catechesis-pages-${VERSION}`;
const ASSETS = `catechesis-assets-${VERSION}`;
const VOICE = 'catechesis-voice-v1'; // ponytail: clips of reworded lines stay until this is changed
const MAX_ASSETS = 250; // oldest are dropped past this, so old deploys' scripts don't pile up
const PAGE_TIMEOUT_MS = 2000;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS, VOICE];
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
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return; // the review page needs a fresh sign-in

  if (request.mode === 'navigate') {
    event.respondWith(pageFirstFromNetwork(request, url));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(assetFromCache(request));
  } else if (url.pathname.startsWith('/voice/')) {
    event.respondWith(voiceFromCache(request));
  } else if (isPublicFile(request, url)) {
    event.respondWith(assetThenRefresh(event, request));
  }
  // Anything else (Next's image optimiser, data requests, the worker itself) goes straight through.
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'save-voice') event.waitUntil(saveVoice(event.data.files));
  if (event.data?.type === 'save') event.waitUntil(save(event.data.page, event.data.files));
});

const latest = (path) => `/latest-page${path}`; // where a page waits until its files are saved

async function save(path, files) {
  const pages = await caches.open(PAGES);
  const page = (await pages.match(latest(path))) ?? (await fetch(path));
  if (!storable(page)) return;
  // A newer page than the one that sent the list (it was slow, so the saved copy was shown): its files aren't known yet.
  // Browsers that run modules never load the polyfills, so they aren't in the list.
  const needs = (await page.clone().text()).match(/\/_next\/static\/[^"'\\\s>)]+/g) ?? [];
  if (!needs.every((file) => files.includes(file) || file.includes('/polyfills-'))) return;

  const assets = await caches.open(ASSETS);
  const nearlyFull = (await assets.keys()).length > MAX_ASSETS - 50;
  await Promise.all(
    files.map(async (file) => {
      const saved = await assets.match(file);
      if (saved && !nearlyFull) return;
      const response = saved ?? (await fetch(file));
      if (!storable(response)) throw new Error(`Could not save ${file}`);
      await assets.put(file, response); // saved again when nearly full, so trim() doesn't take it as old
    })
  );
  await trim(assets);
  await pages.put(path, page);
  await pages.delete(latest(path));
}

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
  const saved = await cache.match(key);
  if (saved && !navigator.onLine) return saved;
  const network = fetch(request).then((response) => {
    if (storable(response)) cache.put(latest(key), response.clone());
    return response;
  });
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

async function voiceFromCache(request) {
  const cache = await caches.open(VOICE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (storable(response)) await cache.put(request, response.clone());
  return response;
}

// One at a time, so a session starting meanwhile isn't slowed. Whatever a lost connection leaves out is saved next time.
async function saveVoice(files) {
  for (const file of files) await voiceFromCache(new Request(file));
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
