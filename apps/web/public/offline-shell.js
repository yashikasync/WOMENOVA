const build = new URL(self.location.href).searchParams.get('build') ?? 'v1';
const cacheName = 'womenova-browser-shell-' + build;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch('/', { cache: 'reload', credentials: 'same-origin' });
    if (!response.ok) throw new Error('Womenova shell unavailable');
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:css|js))"/g)].map(match => match[1]);
    if (!assets.length) throw new Error('Compiled Womenova assets unavailable');
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets, '/womenova-mark.svg']);
    await cache.put('/', response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('womenova-browser-shell-') && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(event.request).catch(async () => (await caches.match('/', { cacheName })) ?? Response.error()));
  } else if (url.pathname.startsWith('/assets/') || url.pathname === '/womenova-mark.svg') {
    event.respondWith((async () => (await caches.match(event.request, { cacheName })) ?? fetch(event.request))());
  }
});
