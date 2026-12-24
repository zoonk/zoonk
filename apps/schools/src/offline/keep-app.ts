import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

/** `public/sw.js` answers from this one. */
const APP_CACHE = "zoonk-schools-app";
/** A script that starts a worker names it, and then the files it loads. */
const WORKER = /"[^"]*worker[^"]*\.js",\[[^\]]*\]/gu;
const ASSET = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s)]+/gu;

function listAssets(text: string): string[] {
  return [...text.matchAll(ASSET)].map(([path]) =>
    path.startsWith("/") ? path : `/_next/${path}`,
  );
}

function listWorkerFiles(script: string): string[] {
  return listAssets([...script.matchAll(WORKER)].map(([files]) => files).join(" "));
}

async function readAsset(cache: Cache, path: string) {
  const kept = await cache.match(path);
  const response = kept ?? (await fetch(path));

  if (!response.ok) {
    throw new Error(`Could not keep ${path} offline (${response.status})`);
  }

  const name = path.split("?")[0];
  const read = () => (kept ?? response.clone()).text();

  let dependencies: string[] = [];

  if (name?.endsWith(".css")) {
    dependencies = listAssets(await read());
  } else if (name?.endsWith(".js")) {
    dependencies = listWorkerFiles(await read());
  }

  return { dependencies, path, save: kept ? null : response };
}

/**
 * Keeps the page a phone opens with no signal, and only the app's own files it needs. A release changes
 * their names, so the ones it no longer names go.
 */
export async function keepApp(offlinePath: string): Promise<void> {
  const { error } = await safeAsync(async () => {
    const page = await fetch(offlinePath);

    if (!page.ok) {
      return;
    }

    const html = await page.clone().text();
    const files = [...new Set(listAssets(html))];
    const cache = await caches.open(APP_CACHE);
    const kept = await cache.keys();
    const paths = new Set(kept.map(({ url }) => new URL(url).pathname + new URL(url).search));

    // Each name says what's in the file, so the same names are the same app.
    if (files.every((path) => paths.has(path))) {
      await cache.put(offlinePath, page);
      return;
    }

    const assets = await Promise.all(files.map((path) => readAsset(cache, path)));
    const linked = new Set(assets.flatMap(({ dependencies }) => dependencies));
    const wanted = new Set([...files, ...linked]);

    await cache.addAll([...linked].filter((path) => !paths.has(path) && !files.includes(path)));
    await Promise.all(assets.flatMap(({ path, save }) => (save ? [cache.put(path, save)] : [])));
    await cache.put(offlinePath, page);

    await Promise.all(
      kept
        .filter(({ url }) => {
          const { pathname, search } = new URL(url);
          return pathname !== offlinePath && !wanted.has(pathname + search);
        })
        .map((request) => cache.delete(request)),
    );
  });

  if (error) {
    logWarning("The app wasn't kept for a room with no signal:", error);
  }
}

/** Without a worker, such as in a private window, everything else still works. */
export async function startWorker(): Promise<void> {
  if ("serviceWorker" in navigator) {
    const { error } = await safeAsync(() => navigator.serviceWorker.register("/sw.js"));

    if (error) {
      logWarning("The app won't open with no signal:", error);
    }
  }
}
