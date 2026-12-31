// Buzzer service worker.
//  - App shell (HTML, CSS, JS, icons) is precached, so launching/waking the app is instant, even offline.
//  - Pages and assets are served from cache first and refreshed in the background (stale-while-revalidate).
//    When a redeploy changes the shell, open pages are told ('shell-updated') and show an "Update ready" pill.
//  - /api, /admin and /uploads are never touched. Push notifications are unchanged.
const CACHE = 'buzzer-shell-v10';                     // bump to drop every cached file at once
const EXTRA = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/favicon-32.png', '/logo-mark.png', '/logo-word.png'];
const SPA = /^\/(?:|explore|notifications|profile(?:\/(?:points|edit))?|settings|create|sports|messages(?:\/[^/]+)?|learn|labs|apps(?:\/[^/]+)?|movies(?:\/[^/]+)?|search|u\/[^/]+|post\/[a-f0-9]{24})$/i;
const STATIC = /\.(?:js|css|png|jpe?g|webp|svg|ico|woff2?|webmanifest)$/i;
const SKIP = /^\/(?:api|admin|admn|uploads|sw\.js)(?:\/|$)/;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const assetsIn = html => [...new Set([...html.matchAll(/(?:src|href)=["'](\/(?!\/)[^"'#]+)["']/g)].map(m => m[1]).filter(u => STATIC.test(u.split('?')[0])))];
const cacheAll = (cache, urls) => Promise.all(urls.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => { })));
const trim = async (cache, max = 160) => { const keys = await cache.keys(); for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]); };

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch('/', { cache: 'reload' });
    if (res.ok) { await cache.put('/', res.clone()); await cacheAll(cache, assetsIn(await res.text())); }
  } catch (_) { }                                    // offline during install: the first online visit fills the cache
  await cacheAll(cache, EXTRA);
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('buzzer-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// keep the worker alive until a background refresh (started after the response was already sent) finishes
function background(e, work) { let done; e.waitUntil(new Promise(r => done = r)); work.then(() => done(), () => done()); }

async function appShell(e) {
  const cache = await caches.open(CACHE), cached = await cache.match('/');
  const refresh = (async () => {
    const res = await fetch('/', { cache: 'no-cache' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return res;
    const fresh = await res.clone().text(), old = cached ? await cached.clone().text() : null;
    await cache.put('/', res.clone());
    if (old !== null && old !== fresh) {
      await cacheAll(cache, assetsIn(fresh));        // warm the new files so "Update ready" is instant
      for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'shell-updated' });
    }
    return res;
  })();
  // Newest page first, so a reload never brings back an old layout. The saved copy is only for slow or lost networks.
  if (cached) {
    background(e, refresh.catch(() => { }));
    const slow = new Promise(done => setTimeout(done, 4000, cached));
    return Promise.race([refresh.then(r => r.ok ? r.clone() : cached, () => cached), slow]);
  }
  try { return await refresh; } catch (_) { return new Response('You are offline. Reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain' } }); }
}

async function staleWhileRevalidate(e) {
  const cache = await caches.open(CACHE), hit = await cache.match(e.request);
  const net = fetch(e.request).then(r => { if (r.ok) { cache.put(e.request, r.clone()).then(() => trim(cache)).catch(() => { }); } return r; });
  if (hit) { background(e, net.catch(() => { })); return hit; }
  try { return await net; } catch (_) { return Response.error(); }
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || req.headers.has('range')) return;   // never intercept video/audio ranges
  const url = new URL(req.url);
  if (url.origin !== location.origin) { if (FONT_HOSTS.includes(url.hostname)) e.respondWith(staleWhileRevalidate(e)); return; }
  if (SKIP.test(url.pathname)) return;
  if (req.mode === 'navigate') { if (SPA.test(url.pathname.replace(/\/+$/, '') || '/')) e.respondWith(appShell(e)); return; }
  if (STATIC.test(url.pathname) || url.pathname.startsWith('/vendor/')) e.respondWith(staleWhileRevalidate(e));
});

self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch (_) {} e.waitUntil(self.registration.showNotification(d.title || 'Buzzer', { body: d.body || '', icon: d.icon || '/icon-192.png', badge: d.badge || '/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, image: d.image || undefined, data: { url: d.url || '/' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(l => { const c = l.find(x => 'focus' in x); return c ? c.focus() : clients.openWindow((e.notification.data && e.notification.data.url) || '/'); })); });
