/* Service worker: makes trips work with no signal.
   - pages: network first, cached copy when offline
   - site files (/_astro, /pagefind): cached, refreshed in the background
   - photos and map tiles: cache first, so anything you've seen once stays available
   - "Save this trip" sends a list of URLs to cache up front */
const V = 'v1';
const PAGES = `pages-${V}`, ASSETS = `assets-${V}`, MEDIA = `media-${V}`, TILES = `tiles-${V}`;
const TILE_LIMIT = 2500;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.endsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isTile = u => /arcgisonline\.com|opentopomap\.org/.test(u.hostname);
const isMedia = u => /wikimedia\.org$/.test(u.hostname);

async function trim(name, max) {
  const c = await caches.open(name); const ks = await c.keys();
  for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]);
}
async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (name === TILES) trim(TILES, TILE_LIMIT); }
  return res;
}
async function networkFirst(req) {
  const c = await caches.open(PAGES);
  try { const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }
  catch { return (await c.match(req)) || (await c.match('/')) || Response.error(); }
}
async function staleWhileRevalidate(req) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.pathname.endsWith('.mp4')) return; // videos stream straight from the network
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req));
  if (u.origin === location.origin) return e.respondWith(staleWhileRevalidate(req));
  if (isTile(u)) return e.respondWith(cacheFirst(req, TILES));
  if (isMedia(u)) return e.respondWith(cacheFirst(req, MEDIA));
});

self.addEventListener('message', e => {
  if (e.data?.type !== 'save') return;
  const port = e.ports[0], urls = [...new Set(e.data.urls)];
  let done = 0, failed = 0;
  e.waitUntil((async () => {
    const pages = await caches.open(PAGES), assets = await caches.open(ASSETS), media = await caches.open(MEDIA);
    const queue = [...urls];
    const worker = async () => {
      while (queue.length) {
        const url = queue.shift();
        try {
          const same = url.startsWith('/');
          const res = await fetch(url, same ? {} : { mode: 'no-cors' });
          if (!res.ok && res.type !== 'opaque') throw 0;
          await (!same ? media : url.startsWith('/_astro/') ? assets : pages).put(url, res);
        } catch { failed++; }
        done++; port.postMessage({ done, total: urls.length, failed });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    port.postMessage({ done, total: urls.length, failed, finished: true });
  })());
});
