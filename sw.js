// Minimal service worker so the site can be installed as an app.
// It caches nothing: every request goes straight to the network,
// so no payment or member data is ever stored on the phone by this file.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  event.respondWith(fetch(event.request));
});
