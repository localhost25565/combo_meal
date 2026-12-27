/// <reference lib="webworker" />

/** Runs in the browser, beside the page. The server fills these in: the version, and every file the game is made of. */
declare const VERSION: string;
declare const FILES: string[];
declare const self: ServiceWorkerGlobalScope;

const PREFIX = "kombo-meal ";
const name = PREFIX + VERSION;

self.addEventListener("install", (e) => {
  // All or nothing, so there is never half a game.
  e.waitUntil(caches.open(name).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  const tidy = async () => {
    for (const old of await caches.keys()) if (old.startsWith(PREFIX) && old !== name) await caches.delete(old);
    await self.clients.claim();
  };
  e.waitUntil(tidy());
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  // Everything else, such as how many people are online, always comes from the server.
  if (request.method !== "GET" || origin !== location.origin || !FILES.includes(pathname)) return;
  e.respondWith(caches.open(name).then((cache) => cache.match(pathname)).then((kept) => kept ?? fetch(request)));
});

export {};
