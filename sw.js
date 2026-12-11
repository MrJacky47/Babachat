/* Baba Chat · service worker: simpan fail supaya aplikasi boleh dibuka tanpa internet */
const CACHE = 'babachat-v12';
const CORE = ['./', 'index.html', 'css/style.css', 'js/app.js', 'manifest.json',
  'data/qna-sembang.json', 'data/qna-permainan.json', 'data/qna-infografik.json', 'data/qna-analisis.json', 'data/audio.json',
  'assets/images/logo-babachat-512.png', 'assets/images/logo-unisza.png', 'data/baba-animasi.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isData = /\/(data\/|js\/|css\/|index\.html|$)/.test(new URL(req.url).pathname);
  if (isData) {
    // kod dan data: cuba internet dahulu supaya kemas kini terus kelihatan
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r; }).catch(() => caches.match(req)));
  } else {
    // gambar dan audio: guna simpanan dahulu
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r; })));
  }
});
