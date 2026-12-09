const CACHE = 'ljk-v3'; // naikkan angka ini setiap rilis baru
const SHELL = ['./', 'index.html', 'app.js', 'ljk-answers.js', 'xlsx-export.js', 'template/ABS_SAS_GANJIL.xlsx'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// network-first: selalu coba ambil versi terbaru, cache hanya cadangan saat offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok && (res.type === 'basic' || res.type === 'cors')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
