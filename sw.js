// Service worker: rede primeiro, cache como reserva (permite jogar offline depois da 1ª visita).
const CACHE = 'vale-aurora-v3';
const CORE = ['./', './index.html', './css/style.css', './manifest.webmanifest',
  './js/main.js', './js/game.js', './js/world.js', './js/units.js', './js/kingdoms.js', './js/render.js', './js/art.js',
  './js/sprites.js', './js/ui.js', './js/input.js', './js/powers.js', './js/save.js', './js/fx.js', './js/util.js', './js/config.js', './js/path.js', './js/planet.js', './js/worldsim.js', './js/globeui.js', './js/icons.js', './js/items.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
