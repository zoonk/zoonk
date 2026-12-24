/**
 * Opens the app with no signal. It keeps no page and no answer of the school's: `src/offline/keep-app.ts`
 * puts the offline page and the app's own files here, and what a teacher sees comes from their phone.
 */
(() => {
  const APP_CACHE = "zoonk-schools-app";

  /** The one kept in this page's language, or in the last one this phone used. */
  const findOffline = async (cache, { pathname }) => {
    const kept = await cache.keys();

    const pages = kept
      .map(({ url }) => new URL(url).pathname)
      .filter((path) => path.endsWith("/offline"));

    return pages.find((path) => pathname.startsWith(path.slice(0, -"offline".length))) ?? pages[0];
  };

  const openPage = async (request, url) => {
    try {
      return await fetch(request);
    } catch {
      const cache = await caches.open(APP_CACHE);
      const kept = await cache.match(url.pathname);

      if (kept) {
        return kept;
      }

      const path = await findOffline(cache, url);
      const to = encodeURIComponent(url.pathname + url.search);
      return path ? Response.redirect(`${path}?to=${to}`) : Response.error();
    }
  };

  /**
   * A worker reads its settings from the end of its address, after the `#`. A kept answer brings an address of
   * its own without them, and a new one takes the address that was asked for.
   */
  const openFile = async (request) => {
    const cache = await caches.open(APP_CACHE);
    const kept = await cache.match(request);
    return kept ? new Response(kept.body, kept) : fetch(request);
  };

  globalThis.addEventListener("install", () => {
    globalThis.skipWaiting();
  });

  globalThis.addEventListener("activate", (event) => {
    event.waitUntil(globalThis.clients.claim());
  });

  globalThis.addEventListener("fetch", (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== "GET" || url.origin !== globalThis.location.origin) {
      return;
    }

    if (request.mode === "navigate") {
      event.respondWith(openPage(request, url));
    } else if (url.pathname.startsWith("/_next/static/")) {
      event.respondWith(openFile(request));
    }
  });
})();
