/* =========================================================
   Smart Bill Pro — Service Worker (sw.js)
   Strictly relative paths for local testing & GitHub Pages
   CRITICAL: NEVER caches script.google.com or script.googleusercontent.com
   ========================================================= */

const CACHE_NAME = "smart-bill-pro-shell-v15";

const APP_SHELL_FILES = [
  "./index.html",
  "./style.css?v=7",
  "./app.js?v=7",
  "./pdf.js?v=6",
  "./admin.js?v=7"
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

function getAllowedShellUrls() {
  const base = self.registration ? self.registration.scope : self.location.href;
  return new Set(APP_SHELL_FILES.map((rel) => new URL(rel, base).href));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        APP_SHELL_FILES.map((file) => cache.add(file).catch(() => null))
      )
    )
  );
  self.skipWaiting();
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

  // Never intercept non-GET requests (POST login, signup, saveBill, admin calls, etc.)
  if (request.method !== "GET") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch (_e) {
    return;
  }

  // CRITICAL: Always bypass cache completely for Google Apps Script endpoints
  if (isAppsScriptRequest(url)) {
    return;
  }

  // Ignore cross-origin requests (CDNs, fonts, WhatsApp links, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  const allowedUrls = getAllowedShellUrls();
  const cleanUrl = new URL(url.href);
  cleanUrl.hash = "";
  const isShellAsset =
    allowedUrls.has(cleanUrl.href) || allowedUrls.has(url.origin + url.pathname);
  const isNavigate = request.mode === "navigate";

  if (!isShellAsset && !isNavigate) {
    return;
  }

  // Network-first for HTML/CSS/JS so updates reflect immediately on mobile and desktop
  event.respondWith(
    fetch(request, { cache: "no-store" })
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.ok &&
          networkResponse.type === "basic" &&
          isShellAsset
        ) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      })
      .catch(() => {
        if (isNavigate) {
          return caches.match("./index.html");
        }
        return caches.match(request);
      })
  );
});
