
const CACHE = 'rrc-shell-v23';
const RRC_PUSH_APP_URL = new URL('/RRC-APP/', self.location.origin).href;

// Display FCM notification payloads while the RRC app is in the background.
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (error) {}
  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.title || 'RRC Notification';
  const options = {
    body: notification.body || data.body || 'You have a new RRC update.',
    icon: notification.icon || '/RRC-APP/icons/rrc-icon-192.png',
    badge: notification.badge || '/RRC-APP/icons/rrc-icon-192.png',
    data: { url: data.url || (payload.fcmOptions && payload.fcmOptions.link) || RRC_PUSH_APP_URL }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(
    (event.notification.data && event.notification.data.url) || RRC_PUSH_APP_URL,
    self.location.origin
  ).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.indexOf('/RRC-APP/') !== -1 && 'focus' in client) {
        await client.focus();
        if ('navigate' in client && client.url !== targetUrl) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});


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

// Activate the new worker and remove older caches.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE)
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
