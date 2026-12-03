/* LTDIA Hub Service Worker (v2.5 · Real Offline Mode + Stale-While-Revalidate Simuladores) */
'use strict';

const CACHE_NAME = 'ltdia-hub-v3.0';
const CORE_SHELL = [
  './',
  './index.html',
  './simulador.html',
  './material.html',
  './manifest.webmanifest',
  './assets/css/style.css',
  './assets/js/pwa.js',
  './assets/js/utils.js',
  './assets/js/prefs.js',
  './assets/js/supabase-client.js',
  './assets/js/sync.js',
  './assets/js/publisher.js',
  './assets/js/materials.js',
  './assets/js/podium.js',
  './assets/js/community.js',
  './assets/js/pomodoro.js',
  './assets/js/app.js',
  './assets/js/version.js',
  './assets/img/favicon.svg',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/apple-touch-icon.png',
  './data/courses.json',
  './data/timeline.json',
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return Promise.allSettled(CORE_SHELL.map(function (u) { return cache.add(u); }));
      })
      .catch(function () {})
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) { return k.startsWith('ltdia-hub-') && k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Cache Stale-While-Revalidate apenas para o SDK oficial do Supabase no jsDelivr (permite cold boot PWA offline)
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('supabase-js') && url.pathname.endsWith('.js')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (cached) {
          const netPromise = fetch(req.url, { mode: 'cors' })
            .then(function (res) {
              if (res && res.status === 200 && (res.type === 'cors' || res.type === 'basic')) {
                cache.put(req, res.clone()).catch(function () {});
              }
              return res;
            })
            .catch(function () { return null; });
          if (cached) {
            event.waitUntil(netPromise);
            return cached;
          }
          return netPromise.then(function (res) {
            return res || new Response('', { status: 503, statusText: 'Offline' });
          });
        });
      })
    );
    return;
  }

  // Nunca intercetar restantes chamadas cross-origin (Supabase API/Storage/Realtime, Office/Google Viewers)
  if (url.origin !== self.location.origin) return;

  // 1. Simuladores HTML: Stale-While-Revalidate (arranque instantâneo e 100% funcional offline no comboio)
  if (url.pathname.includes('/simuladores/') && url.pathname.endsWith('.html')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(function (cache) {
        return cache.match(req).then(function (cached) {
          const netPromise = fetch(req)
            .then(function (res) {
              if (res && res.status === 200 && res.type === 'basic') {
                cache.put(req, res.clone()).catch(function () {});
              }
              return res;
            })
            .catch(function () { return null; });

          if (cached) {
            event.waitUntil(netPromise);
            return cached;
          }
          return netPromise.then(function (res) {
            return res || new Response('Este simulador ainda não foi aberto com internet para ficar em cache offline.', {
              status: 503,
              statusText: 'Offline',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            });
          });
        });
      })
    );
    return;
  }

  // 2. Shell, JSONs e restantes recursos: Network-First com fallback offline (ignoreSearch para ?id=... e ?v=...)
  event.respondWith(
    fetch(req)
      .then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME)
            .then(function (cache) { cache.put(req, copy); })
            .catch(function () {});
        }
        return res;
      })
      .catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) return cached;
          return caches.match(req, { ignoreSearch: true }).then(function (fuzzy) {
            if (fuzzy) return fuzzy;
            if (req.mode === 'navigate') {
              if (url.pathname.endsWith('/simulador.html')) {
                return caches.match('./simulador.html', { ignoreSearch: true });
              }
              if (url.pathname.endsWith('/material.html')) {
                return caches.match('./material.html', { ignoreSearch: true });
              }
              return caches.match('./index.html');
            }
            return new Response('Sem ligação à internet.', {
              status: 503,
              statusText: 'Offline',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            });
          });
        });
      })
  );
});
