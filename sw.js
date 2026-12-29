/* =========================================================
   Billing App — Service Worker (sw.js)
   Optimized for GitHub Pages subpath hosting (strictly relative)
   CRITICAL: Never caches Google Apps Script API requests
   ========================================================= */

const CACHE_NAME = "billing-app-shell-v1";

const APP_SHELL_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./pdf.js",
  "./manifest.json"
];

// Hostnames that must ALWAYS go network-only (never cached)
function isAppsScriptRequest(url) {
  const host = url.hostname.toLowerCase();
  return (
    host === "script.google.com" ||
    host.endsWith(".script.google.com") ||
    host === "script.googleusercontent.com" ||
    host.endsWith(".script.googleusercontent.com")
  );
}

// Normalize same-origin request URLs against our allowed static shell set
function getAllowedShellUrls() {
  const base = self.registration ? self.registration.scope : self.location.href;
  return new Set(APP_SHELL_FILES.map((rel) => new URL(rel, base).href));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL_FILES);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Non-GET requests (e.g. POST saves/deletes) are strictly network-only
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch (_e) {
    return;
  }

  // CRITICAL: Always bypass SW cache completely for Google Apps Script backend
  if (isAppsScriptRequest(url)) {
    return;
  }

  // Ignore cross-origin requests (CDNs, fonts, WhatsApp, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  const allowedUrls = getAllowedShellUrls();
  const cleanUrl = new URL(url.href);
  cleanUrl.hash = "";
  const isShellAsset = allowedUrls.has(cleanUrl.href) || allowedUrls.has(url.origin + url.pathname);
  const isNavigate = request.mode === "navigate";

  // Only handle static app shell assets & same-origin document navigations
  if (!isShellAsset && !isNavigate) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        // Cache ONLY valid same-origin basic responses for allowed app shell files
        if (
          networkResponse &&
          networkResponse.ok &&
          networkResponse.type === "basic" &&
          isShellAsset &&
          !url.search
        ) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigate) {
          return (await caches.match("./index.html")) || (await caches.match("./"));
        }
        return Response.error();
      })
  );
});
