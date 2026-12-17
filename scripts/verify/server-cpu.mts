import { type BrowserContext, type Page, type Request } from "@playwright/test";
import { readCpuMs } from "./server-process.mts";
import { LOAD_TIMEOUT_MS, NETWORK_IDLE_MS } from "./tap.mts";

type ServerLoad = { context: BrowserContext; serverPid: number; url: string };

const SERVER_QUIET_MS = 1000;
const SERVER_POLL_MS = 100;

/**
 * Whether every request finished and a second passed with none starting. Playwright's network idle
 * never comes here: the browser answers a public page's prefetch from its cache and checks it again
 * in the background (`stale-while-revalidate`), and never reports that request as finished, so one
 * of those counts as done at its response.
 */
function watchRequests(tab: Page) {
  const waiting = new Set<Request>();
  const traffic = { lastAt: Date.now() };

  function settle(request: Request) {
    waiting.delete(request);
    traffic.lastAt = Date.now();
  }

  tab.on("request", (request) => {
    waiting.add(request);
    traffic.lastAt = Date.now();
  });

  tab.on("response", (response) => {
    if (response.headers()["cache-control"]?.includes("stale-while-revalidate")) {
      settle(response.request());
    }
  });

  tab.on("requestfinished", settle);
  tab.on("requestfailed", settle);

  const quiet = () => waiting.size === 0 && Date.now() - traffic.lastAt >= SERVER_QUIET_MS;

  return async function untilQuiet(): Promise<boolean> {
    const deadline = Date.now() + NETWORK_IDLE_MS;

    while (!quiet() && Date.now() < deadline) {
      // oxlint-disable-next-line no-await-in-loop -- Polls the tab until its requests finish.
      await tab.waitForTimeout(SERVER_POLL_MS);
    }

    return quiet();
  };
}

/** Null when the load never went quiet, so its CPU isn't the page's. */
async function serverCpuOfLoad({ context, serverPid, url }: ServerLoad): Promise<number | null> {
  const tab = await context.newPage();
  const untilQuiet = watchRequests(tab);

  try {
    const before = readCpuMs(serverPid);
    await tab.goto(url, { timeout: LOAD_TIMEOUT_MS, waitUntil: "load" });
    const quiet = await untilQuiet();
    const after = readCpuMs(serverPid);
    return !quiet || before === null || after === null ? null : after - before;
  } finally {
    await tab.close();
  }
}

/**
 * The server's work for the page: its document, data and prefetches. Another tab of the measured
 * browser already holds the static files, which a CDN serves in production, and the time zone
 * cookie, whose first write reloads a dated page. Node collects its garbage in some loads and not
 * in others, so the lower of two loads is the page's own.
 */
export async function measureServerCpu(load: ServerLoad): Promise<number | null> {
  const first = await serverCpuOfLoad(load);
  const second = first === null ? null : await serverCpuOfLoad(load);
  const measured = [first, second].filter((cpu) => cpu !== null);
  return measured.length > 0 ? Math.min(...measured) : null;
}
