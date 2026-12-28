// Permite abrir el editor sin internet. Siempre intenta primero la versión nueva.
const C = 'editor4k-1', BASE = ['./', 'editor/app.js', 'editor/motor.js', 'editor/estilo.css', 'vendor/bricolage.woff2', 'vendor/mediabunny.min.js', 'app.webmanifest', 'icono-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('editor4k-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/plantillas\//.test(u.pathname)) return;
  e.respondWith((async () => { const c = await caches.open(C);
    try { const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(e.request.mode === 'navigate' ? u.origin + u.pathname : e.request, r.clone()); return r; }
    catch (x) { const g = await c.match(e.request, { ignoreSearch: true }); if (g) return g; throw x; } })());
});
