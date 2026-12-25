// Offline cache: app shell + built-in components. The 18 MB camera model (vendor/mediapipe) is cached the first time camera gaze is used. Network first, fall back to cache.
const CACHE = 'ezeyegaze-v5';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'components/registry.json', 'components/book/index.html', 'components/balloons/index.html', 'components/memory/index.html', 'components/findit/index.html', 'components/sparkles/index.html', 'components/piano/index.html', 'locales/index.json', 'locales/he.json', 'locales/template.json', 'camera/gaze-core.js', 'camera/gaze-ui.js', 'camera/tracker.js', 'features/users.js', 'features/ui.js', 'features/acts.js', 'features/editing.js', 'features/styles.js', 'features/lists.js', 'features/access.js', 'features/media.js', 'features/apps.js', 'features/pointer.js']))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
