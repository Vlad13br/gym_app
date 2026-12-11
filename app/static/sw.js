// Додаток відкривається без інтернету: оболонка й малюнки лежать на телефоні.
const SHELL = 'gym-__V__', ART = 'gym-art-__ART__';
const FILES = ['./', 'app.css', 'app.js', 'logic.js', 'store.js', 'exercises.json', 'equipment.json', 'body.json', 'onest-cyrillic-500.woff2', 'onest-cyrillic-600.woff2', 'onest-cyrillic-800.woff2', 'onest-latin-500.woff2', 'onest-latin-600.woff2', 'onest-latin-800.woff2', 'manifest.webmanifest', 'icon-180.png'];
const ARTS = __LIST__;
self.addEventListener('install', e => e.waitUntil((async () => { await (await caches.open(SHELL)).addAll(FILES.map(f => new Request(f, { cache: 'reload' }))); await self.skipWaiting(); })()));
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('gym-') && k != SHELL && k != ART) await caches.delete(k); await self.clients.claim(); })()); });
async function fetchArt() { const c = await caches.open(ART); for (const a of ARTS) if (!await c.match(a)) await c.add(a).catch(() => { }); }
self.addEventListener('message', e => { if (e.data == 'art') e.waitUntil(fetchArt()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location);
  if (e.request.method != 'GET' || u.origin != base.origin || !u.pathname.startsWith(base.pathname) || u.pathname.startsWith(base.pathname + 'api/')) return;
  e.respondWith((async () => {
    const hit = await caches.match(e.request.mode == 'navigate' ? base.href : e.request, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok && u.pathname.startsWith(base.pathname + 'art/')) (await caches.open(ART)).put(e.request, r.clone());
    return r;
  })());
});
