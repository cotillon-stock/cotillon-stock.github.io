// Reemplazado: la app ahora está en la dirección principal. Este archivo se da de baja solo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => k.startsWith('cotillon-mobile') ? caches.delete(k) : 0))).then(() => self.registration.unregister())));
