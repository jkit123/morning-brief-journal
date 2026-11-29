// Offline shell. Paths are relative so this works under /morning-brief-journal/.
const CACHE = 'morning-brief-v3';
const SHELL = [
  './',
  './index.html',
  './app.js',
  './styles.css',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon.svg',
  './entries.json',
];
const NETWORK_FIRST = new Set(['/', '/index.html', '/app.js', '/sw.js', '/manifest.webmanifest', '/manifest.json', '/styles.css', '/entries.json']);

function scopeUrl() {
  return new URL('./', self.location.href);
}

function relPath(url) {
  const scope = scopeUrl();
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return null;
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest === '' || rest === 'index.html') return '/';
  return '/' + rest;
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const rel = relPath(url);
  if (rel === null) return;

  const isShellNav = req.mode === 'navigate' || rel === '/' || rel === '/index.html';
  if (isShellNav || NETWORK_FIRST.has(rel)) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            const cacheKey = isShellNav ? new URL('./index.html', self.location.href) : req;
            caches.open(CACHE).then((c) => c.put(cacheKey, copy));
          }
          return res;
        })
        .catch(() => caches.match(isShellNav ? new URL('./index.html', self.location.href) : req)
          .then((r) => r || (isShellNav ? caches.match(new URL('./index.html', self.location.href)) : undefined)))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
