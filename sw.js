const CACHE = 'rrc-shell-v22';

const SHELL = [
  '/RRC-APP/',
  '/RRC-APP/index.html',
  '/RRC-APP/manifest.webmanifest',
  '/RRC-APP/icons/rrc-icon-192.png',
  '/RRC-APP/icons/rrc-icon-512.png'
];

const APP_FALLBACK = new URL(
  '/RRC-APP/index.html',
  self.location.origin
).href;

const APP_ROOT = new URL(
  '/RRC-APP/',
  self.location.origin
).href;

// Install the new app shell.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL))
  );

  self.skipWaiting();
});

// Activate the new worker and remove OLDER caches of THIS app only.
// Caches are shared by every app on the same origin (github.io), so only
// names with this app's 'rrc-shell-' prefix are removed. The management PWA's
// 'rrc-management-' caches are left alone.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('rrc-shell-') && key !== CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

// Handle requests.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Never intercept Google Apps Script requests.
  if (
    url.hostname.includes('script.google.com') ||
    url.hostname.includes('script.googleusercontent.com')
  ) {
    return;
  }

  // NETWORK-FIRST for page navigation.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);

        try {
          const response = await fetch(event.request);

          if (response && response.ok) {
            await cache.put(
              APP_FALLBACK,
              response.clone()
            );
          }

          return response;

        } catch (error) {
          // If offline, load the last cached app shell.
          const cached =
            await cache.match(APP_FALLBACK) ||
            await cache.match(APP_ROOT);

          if (cached) return cached;

          return new Response(
            'RRC Photobooth Management System is currently offline.',
            {
              status: 503,
              headers: {
                'Content-Type': 'text/plain; charset=utf-8'
              }
            }
          );
        }
      })()
    );

    return;
  }

  // CACHE-FIRST for other app resources.
  event.respondWith(
    caches.match(event.request).then(
      (cached) => cached || fetch(event.request)
    )
  );
});
