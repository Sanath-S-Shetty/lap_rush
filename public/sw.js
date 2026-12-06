// Service worker for the installable app.
//
// Deliberately NETWORK-FIRST. This is a multiplayer game whose client code has to match
// the server's: `shared/game.js` runs on both sides and the physics must be identical.
// A cache-first worker could happily serve yesterday's client against today's server and
// the prediction would silently drift. So the network always wins, and the cache exists
// only so the app opens when you are offline (to tell you it needs a connection) and so
// the browser considers the app installable.

const CACHE = 'laprush-v1';

// Only the shell. Never the media folders - they are large and change often.
const SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/client.js',
  '/scene3d.js',
  '/sound.js',
  '/clips.js',
  '/voice.js',
  '/touch.js',
  '/shared/game.js',
  '/vendor/three/three.module.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // addAll fails the whole install if any one file 404s, so take them one at a time
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;     // leave third parties alone
  // the live game connection and anything it polls must never be touched
  if (url.pathname.startsWith('/socket.io/')) return;
  // reaction media is big and streamed; let the browser handle it normally
  if (url.pathname.startsWith('/clips')) return;

  e.respondWith(
    fetch(req)
      .then((res) => {
        // keep a fresh copy of shell files for offline start-up
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match('/index.html');
          if (shell) return shell;
        }
        return new Response('Lap Rush needs an internet connection.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' },
        });
      }),
  );
});
