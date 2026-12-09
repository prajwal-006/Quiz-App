const CACHE_NAME = 'scorevault-shell-v2';
const APP_SHELL_URLS = [
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((staleKey) => caches.delete(staleKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypassCache(url) {
  const host = url.hostname;
  const pathname = url.pathname;

  // Never intercept Vite dev server source modules, pre-bundled deps, or HMR internals
  if (
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/') ||
    pathname.startsWith('/@') ||
    /\.(ts|tsx|jsx|mjs)$/i.test(pathname) ||
    url.searchParams.has('v') ||
    url.searchParams.has('t') ||
    url.searchParams.has('import')
  ) {
    return true;
  }

  // Never cache backend APIs, live exams, Firebase/Firestore, Auth, or Razorpay payments
  if (pathname.startsWith('/api/')) return true;
  if (
    host.includes('googleapis.com') ||
    host.includes('firebaseio.com') ||
    host.includes('firebaseapp.com') ||
    host.includes('identitytoolkit') ||
    host.includes('securetoken') ||
    host.includes('razorpay.com') ||
    host.includes('accounts.google.com')
  ) {
    return true;
  }
  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (shouldBypassCache(url)) return;

  // Network-first for HTML page navigations so latest deployments load immediately
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match('/') || caches.match(request))
    );
    return;
  }

  // Only cache static media/icons/fonts with cache-first; keep JS/CSS network-first
  const isMediaAsset =
    /\.(svg|png|jpg|jpeg|webp|woff2?|ico)$/i.test(url.pathname) ||
    request.destination === 'image' ||
    request.destination === 'font';

  if (isMediaAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        });
      })
    );
    return;
  }

  // Production built bundles under /assets/: network-first with offline cache fallback
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
  }
});
