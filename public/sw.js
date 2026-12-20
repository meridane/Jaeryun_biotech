const APP_VERSION = "collecta-pwa-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (event.request.method !== "GET") return;

  // COLLECTA is online-only: always request fresh content from the server.
  // No user data, pages, or API responses are cached for offline use.
  event.respondWith(fetch(event.request));
});
