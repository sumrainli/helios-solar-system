/* HELIOS 太阳系观测仪 · Service Worker（构建时由 vite.config.ts 注入版本号与预缓存清单） */
/* global self, caches, fetch, Response */

const VERSION = '__HELIOS_VERSION__';
const PRECACHE = __HELIOS_PRECACHE__;
const RUNTIME_CACHE = 'helios-runtime';
const INDEX_URL = new URL('index.html', self.location.href).href;
const PRECACHE_URLS = PRECACHE.map((path) => new URL(path, self.location.href).href);

/**
 * 去掉响应里的 Vary 头再缓存：
 * 预缓存时用 fetch(url) 取回的响应没有 Origin 头，而页面里的模块脚本是 crossorigin 请求、带 Origin；
 * 若响应带 `Vary: Origin`，cache.match(request) 会因为头不一致匹配失败（离线时资源就加载不出来）。
 */
function withoutVary(res) {
  const headers = new Headers(res.headers);
  headers.delete('vary');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
const MATCH_OPTS = { ignoreVary: true };

/* ---------- 安装：把首屏外壳（页面、脚本、样式、字体、图标、32 张基础贴图）全部预缓存 ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            // index.html 必须取最新（避免 HTTP 缓存里的旧 HTML 指向已被替换的哈希资源）；
            // 其余走默认 HTTP 缓存：页面刚刚加载过它们，命中缓存就不会在首次访问时重复下载 4MB
            const res = await fetch(url, url === INDEX_URL ? { cache: 'reload' } : undefined);
            if (res && res.ok) await cache.put(url, withoutVary(res));
          } catch {
            /* 单个资源失败不影响其余预缓存 */
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

/* ---------- 激活：清掉旧版本缓存，立刻接管页面 ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== VERSION && key !== RUNTIME_CACHE).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

/* 运行时缓存只存按需资源（8K/4K 贴图、NASA 模型等）；条数封顶，避免无限增长 */
const RUNTIME_MAX = 64;
async function trimRuntime(cache) {
  const keys = await cache.keys();
  while (keys.length > RUNTIME_MAX) {
    const oldest = keys.shift();
    if (oldest) await cache.delete(oldest);
  }
}

/* 页面导航：网络优先（保证拿到最新 HTML）；断网时回退到预缓存的 index.html */
async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  try {
    return await fetch(request);
  } catch {
    const cached = await cache.match(INDEX_URL);
    if (cached) return cached;
    return new Response('<h1>离线中</h1><p>太阳系观测仪暂时无法联网，请检查网络后重试。</p>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
}

/* 静态资源：缓存优先；预缓存里没有的（hi_*.webp、models/*.glb 等）取回后放进运行时缓存 */
async function cacheFirst(request) {
  const precache = await caches.open(VERSION);
  const hit = await precache.match(request, MATCH_OPTS);
  if (hit) return hit;

  const runtime = await caches.open(RUNTIME_CACHE);
  const cached = await runtime.match(request, MATCH_OPTS);
  if (cached) return cached;

  try {
    const res = await fetch(request);
    if (res && res.ok && res.type === 'basic' && !request.headers.has('range')) {
      await runtime.put(request, withoutVary(res.clone()));
      await trimRuntime(runtime);
    }
    return res;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 开发服务器（vite dev）的模块请求不拦截：避免本地调试时被旧的预览版 SW 缓存住
  if (url.pathname.includes('/src/') || url.pathname.includes('/node_modules/') || url.pathname.startsWith('/@')) return;
  if (url.pathname.endsWith('/sw.js')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});