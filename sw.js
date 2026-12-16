const CACHE_NAME = 'neon-overdrive-v2.0.8';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './styles/main.css',
  './src/main.js',
  './src/core/engine.js',
  './src/core/input.js',
  './src/core/spatialHash.js',
  './src/data/weapons.js',
  './src/data/mechs.js',
  './src/data/stages.js',
  './src/data/upgrades.js',
  './src/systems/save.js',
  './src/systems/terrain.js',
  './src/systems/particles.js',
  './src/systems/enemies.js',
  './src/systems/combat.js',
  './src/systems/renderer.js',
  './src/audio/synth.js',
  './src/ui/screens.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first with offline cache fallback so updates always appear immediately
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
