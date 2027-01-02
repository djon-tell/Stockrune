/*
 * Stockrune Service Worker — app shell caching.
 *
 * Bump CACHE_VERSION on every deploy that changes shell files, and keep
 * PRECACHE in sync with the files the app needs to boot offline.
 */

const CACHE_PREFIX = 'stockrune-';
const CACHE_VERSION = `${CACHE_PREFIX}v4`;

const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/tokens.css',
  '/css/base.css',
  '/css/nav.css',
  '/css/forms.css',
  '/css/inventory.css',
  '/js/app.js',
  '/js/alerts.js',
  '/js/router.js',
  '/js/theme.js',
  '/js/templates.js',
  '/js/utils.js',
  '/js/components/bottomNav.js',
  '/js/components/confirmDialog.js',
  '/js/components/datePicker.js',
  '/js/components/groupFilter.js',
  '/js/components/groupForm.js',
  '/js/components/groupSelect.js',
  '/js/components/inventoryCard.js',
  '/js/components/itemForm.js',
  '/js/components/itemPicker.js',
  '/js/components/longPress.js',
  '/js/components/popover.js',
  '/js/services/storageService.js',
  '/js/views/home.js',
  '/js/views/status.js',
  '/js/views/add.js',
  '/js/views/edit.js',
  '/js/views/groups.js',
  '/js/views/restock.js',
  '/js/views/profile.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstShell(request));
    return;
  }

  // Stale-while-revalidate for static assets.
  const networkFetch = fetch(request).then(async (response) => {
    if (response.ok) {
      const cache = await caches.open(CACHE_VERSION);
      await cache.put(request, response.clone());
    }
    return response;
  });
  event.waitUntil(networkFetch.then(() => undefined, () => undefined));
  event.respondWith(caches.match(request).then((cached) => cached || networkFetch));
});

/** Network-first for page loads so new deploys show up; cached shell when offline. */
async function networkFirstShell(request) {
  const cache = await caches.open(CACHE_VERSION);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put('/index.html', response.clone());
    return response;
  } catch {
    return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
  }
}
