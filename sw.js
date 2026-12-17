
// Firebase Cloud Messaging background support for RRC device notifications.
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCz08J41y6iXXh-mtnx-WZ8WmteJJhmDIo',
  authDomain: 'rrc-device-notifications.firebaseapp.com',
  projectId: 'rrc-device-notifications',
  storageBucket: 'rrc-device-notifications.firebasestorage.app',
  messagingSenderId: '975309607145',
  appId: '1:975309607145:web:448e5db23b866594efa078',
  measurementId: 'G-Y0W3V77G2Y'
});

const rrcMessaging = firebase.messaging();
rrcMessaging.onBackgroundMessage((payload) => {
  // FCM automatically displays messages that already contain a notification payload.
  // Only data-only messages are displayed manually here, preventing duplicate alerts.
  if (payload && payload.notification) return;
  const notification = payload && payload.notification || {};
  const data = payload && payload.data || {};
  const title = notification.title || data.title || 'RRC Notification';
  const options = {
    body: notification.body || data.body || 'You have a new RRC update.',
    icon: notification.icon || '/RRC-APP/icons/rrc-icon-192.png',
    badge: notification.badge || '/RRC-APP/icons/rrc-icon-192.png',
    tag: data.notificationKey || undefined,
    data: {
      url: data.actionUrl || data.url ||
        (payload && payload.fcmOptions && payload.fcmOptions.link) ||
        'https://riverrevircreations-cpu.github.io/RRC-APP/'
    }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification && event.notification.data &&
    event.notification.data.url
    ? event.notification.data.url
    : 'https://riverrevircreations-cpu.github.io/RRC-APP/';
  event.waitUntil((async () => {
    const requested = new URL(target, self.location.origin);
    const appRoot = new URL('/RRC-APP/', self.location.origin);
    const url = requested.origin === self.location.origin && requested.pathname.startsWith(appRoot.pathname)
      ? requested.href
      : appRoot.href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === url && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});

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
