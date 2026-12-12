const CACHE_VERSION = 'v3';
const SHELL_CACHE = `streamwilly-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `streamwilly-runtime-${CACHE_VERSION}`;

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>StreamWilly — Offline</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#0A0A0A; color:#fff; font-family:system-ui,sans-serif; padding:24px; text-align:center; }
    .card { max-width:360px; width:100%; background:#141414; border:1px solid rgba(255,255,255,0.12); border-radius:20px; padding:28px 20px; }
    .logo { font-size:26px; font-weight:800; margin-bottom:14px; }
    .logo span { color:#E50914; }
    h1 { font-size:20px; margin:0 0 10px; }
    p { font-size:15px; color:#b3b3b3; line-height:1.5; margin:0 0 20px; }
    button { width:100%; padding:14px 20px; font-size:16px; font-weight:700; border:none; border-radius:12px; background:#E50914; color:#fff; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">Stream<span>Willy</span></div>
    <h1>You're Offline</h1>
    <p>Connect to the internet to load StreamWilly movies and series.</p>
    <button onclick="location.reload()">Try Again</button>
  </div>
</body>
</html>`;

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(async (cache) => {
        await Promise.allSettled(
          APP_SHELL_URLS.map(async (url) => {
            const response = await fetch(url, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(url, response.clone());
            }
          })
        );
      })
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
            .filter(
              (key) =>
                key.startsWith('streamwilly-') &&
                key !== SHELL_CACHE &&
                key !== RUNTIME_CACHE
            )
            .map((oldKey) => caches.delete(oldKey))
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
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname.startsWith('/_aistudio') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Navigation requests (SPA routes): network-first, fallback to cached shell or branded offline screen
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return networkRes;
        })
        .catch(async () => {
          const cachedIndex = await caches.match('/index.html');
          if (cachedIndex) return cachedIndex;
          const cachedRoot = await caches.match('/');
          if (cachedRoot) return cachedRoot;
          return new Response(OFFLINE_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        })
    );
    return;
  }

  // App shell & static assets: cache-first / stale-while-revalidate with guaranteed Response
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches
              .open(RUNTIME_CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return networkRes;
        })
        .catch(
          () =>
            cached ||
            new Response('', {
              status: 504,
              statusText: 'Gateway Timeout',
            })
        );

      return cached || networkFetch;
    })
  );
});
