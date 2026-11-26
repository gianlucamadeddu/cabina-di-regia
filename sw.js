/* Cabina di Regia · service worker
   L'app si apre anche senza connessione. Quando sei online scarica
   sempre la versione più recente (prima la rete, poi la copia salvata). */
const CACHE = 'cabina-regia-v2';
const SHELL = ['./', './index.html', './cloud.js', './firebase-config.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  /* file dell'app: prima la rete (chiedendo sempre la versione nuova), poi la copia */
  if (url.origin === location.origin) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  /* carattere Montserrat e librerie Firebase: prima la copia, poi la rete */
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(n => { const c = n.clone(); caches.open(CACHE).then(x => x.put(req, c)); return n; })));
  }
  /* tutto il resto (dati Firebase) passa direttamente */
});
