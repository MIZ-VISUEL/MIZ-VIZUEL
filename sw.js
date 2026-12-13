// MIZ VISUEL — service worker · v1.0.4
// Garde l'interface en cache pour qu'elle s'ouvre même sans réseau.
// Les données passent toujours par le réseau (jamais mises en cache ici).
const CACHE = 'miz-visuel-1.0.4';
const FICHIERS = [
  './', './index.html', './style.css?v=1.0.4', './app.js?v=1.0.4', './config.js?v=1.0.4',
  './manifest.webmanifest', './assets/logo.png', './assets/oeil.png', './assets/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // réseau d'abord (pour recevoir les mises à jour), cache si hors ligne
  e.respondWith(
    fetch(e.request).then(rep => {
      const copie = rep.clone();
      caches.open(CACHE).then(c => c.put(e.request, copie));
      return rep;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
