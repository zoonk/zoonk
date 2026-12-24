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

async function readText(path: string): Promise<string> {
  const response = await fetch(path);
  return response.ok ? response.text() : "";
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

    const styles = files.filter((path) => path.split("?")[0]?.endsWith(".css"));
    const inStyles = await Promise.all(styles.map((path) => readText(path)));
    const scripts = files.filter((path) => path.split("?")[0]?.endsWith(".js"));
    const inScripts = await Promise.all(scripts.map((path) => readText(path)));

    const wanted = [
      ...new Set([
        ...files,
        ...inStyles.flatMap((text) => listAssets(text)),
        ...inScripts.flatMap((text) => listWorkerFiles(text)),
      ]),
    ];

    await cache.addAll(wanted.filter((path) => !paths.has(path)));
    await cache.put(offlinePath, page);

    await Promise.all(
      kept
        .filter(({ url }) => {
          const { pathname, search } = new URL(url);
          return pathname !== offlinePath && !wanted.includes(pathname + search);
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
