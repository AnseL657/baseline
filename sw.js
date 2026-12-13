/*
 * Baseline · 可选离线缓存 Service Worker（v3）
 *
 * 用法：把本文件与 Baseline_每日消费基准线_v3.html 放在同一目录，
 * 通过 HTTPS（或 localhost）访问页面即可自动注册。页面会先探测 ./sw.js，
 * 探测不到就跳过注册，不会留下 404。
 *
 * 策略：同源页面走「网络优先 + 缓存兜底」，其余同源资源走「缓存优先」；
 * 跨域请求（GitHub API 等）完全不拦截，避免把账本缓存到别处。
 */

const CACHE_NAME = 'baseline-v3-cache';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // 导航请求：先联网拿最新版，离线时回退到上次缓存的页面
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const hit = await caches.match(req);
          if (hit) return hit;
          return new Response(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
            '<p style="font:15px/1.7 -apple-system,sans-serif;padding:28px;color:#334155">' +
            '离线状态下没有可用的页面缓存。请联网打开一次 Baseline，之后即可离线使用。</p>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // 其他同源资源：缓存优先，未命中再联网并写入缓存
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
