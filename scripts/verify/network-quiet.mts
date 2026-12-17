import { type Page, type Request } from "@playwright/test";

const IDLE_MS = 500;
const TIMEOUT_MS = 15_000;
const POLL_MS = 100;

/**
 * The page's unfinished requests, from when it's called. Chromium never reports the background
 * check it makes for a `stale-while-revalidate` answer it served from its cache as finished, which
 * keeps Playwright's `networkidle` from ever coming, so that check (type `other`, where the page's
 * own fetches are `fetch`) counts as done at its response. `next start` sends that header on
 * prerendered pages and their prefetches; Vercel doesn't, so a learner's browser never makes it.
 */
export function watchNetwork(page: Page) {
  const waiting = new Set<Request>();
  let lastAt = Date.now();

  function settle(request: Request) {
    waiting.delete(request);
    lastAt = Date.now();
  }

  page.on("request", (request) => {
    waiting.add(request);
    lastAt = Date.now();
  });

  page.on("response", (response) => {
    const background = response.request().resourceType() === "other";

    if (background && response.headers()["cache-control"]?.includes("stale-while-revalidate")) {
      settle(response.request());
    }
  });

  page.on("requestfinished", settle);
  page.on("requestfailed", settle);

  return {
    /** Whether nothing is waiting and nothing started or ended in the last `ms`. */
    quietFor: (ms: number) => waiting.size === 0 && Date.now() - lastAt >= ms,
  };
}

export type Network = ReturnType<typeof watchNetwork>;

/** Playwright's `networkidle`, which this page reaches: false when the deadline comes first. */
export async function waitForNetworkIdle(
  page: Page,
  network: Network,
  { idleMs = IDLE_MS, timeoutMs = TIMEOUT_MS }: { idleMs?: number; timeoutMs?: number } = {},
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;

  while (!network.quietFor(idleMs) && Date.now() < deadline) {
    // oxlint-disable-next-line no-await-in-loop -- Polls the page until its requests finish.
    await page.waitForTimeout(POLL_MS);
  }

  return network.quietFor(idleMs);
}
