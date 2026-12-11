// Sube la versión si cambias archivos de la app (no hace falta para dias.json)
const CACHE = 'adviento-2026-v10';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'arbol.png', 'personaje-el.png', 'personaje-ella.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  // Vídeos, audios y peticiones por rangos: que los gestione el navegador directamente
  if (req.headers.has('range') || /\.(mp4|mov|m4v|webm|mp3|m4a|aac|ogg|wav)$/i.test(url.pathname)) return;
  // dias.json: SIEMPRE red, nunca caché (el navegador resuelve el fallo en app.js)
  if (url.pathname.endsWith('dias.json') || url.pathname.endsWith('recompensas.json')) {
    e.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }
  // Resto: red primero, caché como respaldo sin conexión
  e.respondWith(
    fetch(req).then(res => {
      if (res.status === 200 && url.origin === location.origin) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
