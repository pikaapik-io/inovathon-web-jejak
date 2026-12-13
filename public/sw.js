// Service worker JEJAK CC112: demo tetap jalan saat internet di lokasi pitching buruk.
// - Halaman: jaringan dulu, cadangan dari cache (versi baru tetap terambil saat online).
// - Aset ber-hash (JS, CSS, font, gambar): cache dulu.
// - Peta OpenFreeMap: gaya peta & daftar tile (alamatnya tetap, isinya berganti) jaringan dulu;
//   tile, huruf, dan ikon peta (alamatnya berversi) cache dulu.
//   Buka layar operator dan coba satu panggilan sebelum pitching agar peta area demo tersimpan.
const CACHE_APP = 'jejak-app-v2';
const CACHE_PETA = 'jejak-peta-v2';
const DIPAKAI = [CACHE_APP, CACHE_PETA];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((semua) => Promise.all(semua.filter((n) => !DIPAKAI.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);

async function cacheDulu(namaCache, req) {
  const cache = await caches.open(namaCache);
  const ada = await cache.match(req);
  if (ada) return ada;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function jaringanDulu(namaCache, req) {
  const cache = await caches.open(namaCache);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const ada = await cache.match(req);
    if (ada) return ada;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'tiles.openfreemap.org') {
    // /styles/positron dan /planet menunjuk ke versi tile terbaru: jangan dibekukan di cache
    const berubah = url.pathname.startsWith('/styles/') || /^\/planet\/?$/.test(url.pathname);
    e.respondWith(berubah ? jaringanDulu(CACHE_PETA, req) : cacheDulu(CACHE_PETA, req));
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
