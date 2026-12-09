const CACHE = 'ljk-v1';
const SHELL = ['./', 'index.html', 'app.js', 'ljk-answers.js', 'xlsx-export.js', 'template/ABS_SAS_GANJIL.xlsx'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// cache-first; opencv/exceljs (lokal atau CDN) ikut tersimpan saat pertama dimuat
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok && (res.type === 'basic' || res.type === 'cors')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return res;
  }).catch(() => hit)));
});
