// Retest service worker. Build: gr-v184
const V='gr-v184';
const CACHE = V;
const ASSETS = ['./', 'index.html', 'app.js', 'engine.js', 'indicators.js', 'news.js', 'sync.js', 'tradeocr.js', 'planread.js', 'tradeimport.js', 'csvdata.js', 'practice.js', 'patterns.js', 'looks.js', 'classart.js', 'explain.js', 'style.css', 'lightweight-charts.js', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// network first, fall back to cache when offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('/vault/')) return; // big encrypted data file: saved by the app itself, not cached here
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)).catch(() => {}); return r; }).catch(() => caches.match(e.request)));
});
