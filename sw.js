// Permite instalar la versión web como app y usarla sin internet.
// Con internet siempre trae la última versión.
const CACHE = 'cotillon-v17';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'core.js', 'web-api.js', 'tecnico.js', 'activacion.js', 'remito.js', 'clientes.js', 'pedidos.js', 'vendor/xlsx.full.min.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'logo.png', 'sin-foto.svg', 'favicon.ico', 'mobile/', 'mobile/index.html', 'mobile/mobile.css', 'mobile/mobile.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  const req = e.request.mode === 'navigate' ? e.request.url : e.request;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
