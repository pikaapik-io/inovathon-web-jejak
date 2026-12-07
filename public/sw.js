// Service worker JEJAK: demo tetap jalan saat internet di lokasi pitching buruk.
// - Halaman: jaringan dulu, cadangan dari cache (versi baru tetap terambil saat online).
// - Aset ber-hash (JS, CSS, font, gambar): cache dulu.
// - Tile peta OSM: cache dulu. Buka dasbor dan area demo sekali sebelum pitching agar tile tersimpan.
const CACHE_APP = 'jejak-app-v1';
const CACHE_TILE = 'jejak-tile-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function cacheDulu(namaCache, req) {
  const cache = await caches.open(namaCache);
  const ada = await cache.match(req);
  if (ada) return ada;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'tile.openstreetmap.org') {
    e.respondWith(cacheDulu(CACHE_TILE, req));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const salinan = res.clone();
          caches.open(CACHE_APP).then((c) => c.put('/index.html', salinan));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }
  e.respondWith(cacheDulu(CACHE_APP, req));
});
