/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: SERVICE WORKER (VERSION 54)
 * Offline resilient app shell and network-first market data
 * ============================================================================
 */

const CACHE_NAME = "gold-terminal-v54";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
  "./css/app.css?v=54",
  "./js/app.js?v=54",
  "./js/live-price-config.js?v=54",
  "./js/local-tools.js?v=54",
  "./js/ml-engine.js?v=54",
  "./js/quant-risk.js?v=54",
  "./js/scheme-optimizer.js?v=54",
  "./js/share-cards.js?v=54",
  "./js/audio-chimes.js?v=54"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn("SW precache skipped failed assets:", err);
      })
    )
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", event => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys =>
        Promise.all(
          keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
        )
      )
    ])
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/sw.js")) return;

  // Navigation / HTML requests: Network-first with offline app-shell fallback
  if (event.request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/")) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (!response || response.status !== 200 || response.type !== "basic" || response.redirected) return response;
          return caches.open(CACHE_NAME)
            .then(cache => cache.put(event.request, response.clone()))
            .then(() => response, () => response);
        })
        .catch(() =>
          caches.match(event.request, { ignoreSearch: true })
            .then(cached => cached || caches.match("./index.html", { ignoreSearch: true }))
            .then(res => res || new Response("Offline", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" }
            }))
        )
    );
    return;
  }

  // Same-origin data requests: Network-first with cache fallback and 503 on miss
  if (url.pathname.includes("/data/") || url.pathname.endsWith("/live")) {
    // Pollers add a fresh query string on every check. Keep one current entry
    // per data path instead of accumulating a cache key every minute.
    const cacheKey = new Request(url.origin + url.pathname, { method: "GET" });
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (!response || response.status !== 200 || response.type !== "basic") return response;
          return caches.open(CACHE_NAME)
            .then(cache => cache.put(cacheKey, response.clone()))
            .then(() => response, () => response);
        })
        .catch(() =>
          caches.match(cacheKey).then(cached =>
            cached || new Response(JSON.stringify({ error: "offline" }), {
              status: 503,
              headers: { "Content-Type": "application/json; charset=utf-8" }
            })
          )
        )
    );
    return;
  }

  // Same-origin app shell / static assets: stale-while-revalidate. Keep query
  // strings in cache keys so a versioned URL never receives an older build.
  event.respondWith(
    caches.match(event.request).then(cached => {
      const networkFetch = fetch(event.request).then(response => {
        if (!response || response.status !== 200 || response.type !== "basic") return response;
        return caches.open(CACHE_NAME)
          .then(cache => cache.put(event.request, response.clone()))
          .then(() => response, () => response);
      }).catch(() => cached || new Response("Offline", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      }));

      event.waitUntil(networkFetch);
      return cached || networkFetch;
    })
  );
});
