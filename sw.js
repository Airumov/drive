const CACHE = 'd2m-v0.48beta2';
const ASSETS = ['./', './index.html', './collector.js', './lz-string.js', './manifest.json', './icon.svg', './logo.jpeg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  /* Запросы с параметром ?t=... (cache-bust закладки-загрузчика) не кэшируются вообще */
  if (url.searchParams.has('t')) {
    e.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }
  /* Навигация и collector.js — всегда из сети (network-first): иначе после перезаливки
     файлов браузер отдал бы устаревшие index.html (без обработки #d=) или collector.js */
  const isNav = req.mode === 'navigate';
  const isCollector = url.pathname.endsWith('/collector.js');
  if (isNav || isCollector) {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(isNav ? './' : req, copy));
          return res;
        })
        .catch(() => caches.match(req).then(m => m || caches.match('./')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(hit =>
      hit ||
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    )
  );
});
