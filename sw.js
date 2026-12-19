const CACHE = 'quintas-otinapa-offline-v13';
const FILES = ['./index.html', './visor.css', './visor.js', './mapa-base.js', './proyecto.js',
  './logo-circular.png', './audio-otinapa.js', './audio-alternos.js', './estados-config.js', './manifest.webmanifest',
  './icono-192.png', './icono-512.png'];
const assets = new Set(FILES.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('install', event => {
  const requests = FILES.map(path => new Request(path, {cache: 'reload'}));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('quintas-otinapa-offline-') && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (url.href === self.registration.scope || assets.has(url.href)) {
    const key = url.href === self.registration.scope ? './index.html' : url.href;
    event.respondWith(caches.open(CACHE).then(cache => cache.match(key))
      .then(cached => cached || fetch(event.request)));
  }
});
