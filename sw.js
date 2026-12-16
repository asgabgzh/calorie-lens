/* 热量镜 CalorieLens · Service Worker（构建时由 build-pwa.mjs 注入缓存名）
   整站就一个 HTML（数据、图标、样式全内联），缓存策略很简单：
   安装时逐个预缓存外壳（allSettled，个别文件失败不影响整体），
   之后 cache-first + 后台更新，断网也能打开。 */
const CACHE = 'calorielens-fc72e2f1ea';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.allSettled(ASSETS.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // 只处理本源的 http(s) GET；其它一律放行不缓存
  if (req.method !== 'GET') return;
  if (url.origin !== location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (req.headers.has('range')) return;

  // 页面导航：优先网络（拿新版本），失败回落到缓存
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        // 只缓存本源的正常 200 响应
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      } catch (err) {
        const hit = await caches.match('./index.html');
        return hit || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 静态资源：缓存优先
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
