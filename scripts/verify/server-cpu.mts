import { type BrowserContext } from "@playwright/test";
import { waitForNetworkIdle, watchNetwork } from "./network-quiet.mts";
import { readCpuMs } from "./server-process.mts";
import { LOAD_TIMEOUT_MS } from "./tap.mts";

type ServerLoad = { context: BrowserContext; serverPid: number; url: string };

const SERVER_QUIET_MS = 1000;

/** Null when the load never went quiet, so its CPU isn't the page's. */
async function serverCpuOfLoad({ context, serverPid, url }: ServerLoad): Promise<number | null> {
  const tab = await context.newPage();
  const network = watchNetwork(tab);

  try {
    const before = readCpuMs(serverPid);
    await tab.goto(url, { timeout: LOAD_TIMEOUT_MS, waitUntil: "load" });
    const quiet = await waitForNetworkIdle(tab, network, { idleMs: SERVER_QUIET_MS });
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
