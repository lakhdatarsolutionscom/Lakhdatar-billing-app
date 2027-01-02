/* =========================================================
   Lakhdatar Billing App — Service Worker (sw.js)
   Network-first static shell | NEVER caches Apps Script / Sheets API
   ========================================================= */

const CACHE_NAME = "lakhdatar-billing-v14";

const CORE_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./style.css?v=13",
  "./chatbot.css?v=12",
  "./app.js?v=14",
  "./pdf.js?v=13",
  "./admin.js?v=14",
  "./chatbot.js?v=14"
];

function isAppsScriptRequest(url) {
  const host = url.hostname.toLowerCase();
  return (
    host === "script.google.com" ||
    host.endsWith(".script.google.com") ||
    host === "script.googleusercontent.com" ||
    host.endsWith(".script.googleusercontent.com")
  );
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_FILES.map((file) => cache.add(file).catch(() => null))
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Skip non-GET requests (POST login, signup, saveBill, admin calls, etc.)
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch (_e) {
    return;
  }

  // CRITICAL: Never cache or intercept Google Apps Script / Sheets calls
  if (isAppsScriptRequest(url)) {
    return;
  }

  // Ignore cross-origin requests (CDNs, fonts, WhatsApp links, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first for same-origin HTML/CSS/JS/assets; cache fallback when offline
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === "basic"
        ) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return Response.error();
        })
      )
  );
});
