import { type Page } from "@playwright/test";
import { waitForNetworkIdle, watchNetwork } from "./network-quiet.mts";
import { holdStill } from "./states-wait.mts";
import { LOAD_TIMEOUT_MS } from "./tap.mts";

/**
 * Only what reads: a write is aborted, so nothing the walk does changes data or starts AI. While the
 * page loads it sends what its load sends (a lesson records its start), as the measured load did,
 * so the walk acts on the page a learner sees rather than its failed-save state.
 */
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * What a page sends as it closes (a draft, a lesson's clock) goes out after Playwright stops
 * seeing its requests, so nothing could abort it. The page never hears that it's closing instead:
 * this listener is on the window before any of its own.
 */
function closeSilently() {
  for (const type of ["beforeunload", "pagehide", "unload", "visibilitychange"]) {
    globalThis.addEventListener(
      type,
      (event) => {
        event.stopImmediatePropagation();
      },
      { capture: true },
    );
  }
}

export type WriteGuard = { blocked: () => number; loading: (on: boolean) => void };

export async function guardWrites(page: Page): Promise<WriteGuard> {
  let blocked = 0;
  let loading = false;

  await page.addInitScript(closeSilently);

  await page.route("**/*", async (route) => {
    if (loading || READS.has(route.request().method())) {
      await route.continue();
      return;
    }

    blocked += 1;
    await route.abort();
  });

  return {
    blocked: () => blocked,
    loading: (on) => {
      loading = on;
    },
  };
}

/** Loads the page with its own writes let through, and waits until it holds still. */
export async function loadPage(page: Page, url: string, guard: WriteGuard) {
  guard.loading(true);
  const network = watchNetwork(page);

  try {
    await page.goto(url, { timeout: LOAD_TIMEOUT_MS });
    await waitForNetworkIdle(page, network);
    await holdStill(page);
  } finally {
    guard.loading(false);
  }
}
