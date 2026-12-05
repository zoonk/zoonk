import { type Page, type Route } from "@playwright/test";
import { classifyRequest, pathOf } from "./requests.mts";

/** As long as a learner waits on a tap before it reads as slow: past it, the page needed the server. */
const PREFETCH_GRACE_MS = 1000;

/** Less than this share of the settled page's words means the tap drew only part of it. */
const SHOWN_SHARE = 0.9;

/** The words the destination shows, or false while it shows a skeleton or another page. */
function shownWords(destination: string): number | false {
  const here = new URL(location.href);
  here.searchParams.delete("_rsc");

  if (here.pathname + here.search !== destination) {
    return false;
  }

  // The router keeps the page it left mounted but hidden, and its `main` can come first.
  const main = [...document.querySelectorAll("main")].find((element) => element.checkVisibility());

  if (!main) {
    return false;
  }

  const skeleton = [...main.querySelectorAll('[data-slot="skeleton"]')].some(
    (element) => element.checkVisibility() && element.getClientRects().length > 0,
  );

  // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- Only `innerText` skips the router's hidden pages (`display: none`), which `textContent` would count.
  const words = main.innerText.split(/\s+/u).filter(Boolean).length;
  return !skeleton && words > 0 && words;
}

/**
 * Next sends a request for the page on every tap, for what the page keeps for the navigation, even
 * when its prefetch already drew it. So the tap's request for its page waits until the page shows
 * without it: a page that never does within the grace, or shows only part of what it settles on,
 * needed the server.
 */
export async function holdNavigationRequest({ page, to }: { page: Page; to: string }) {
  const destination = pathOf(to);
  let waited = false;
  let shown: number | null = null;

  async function hold(route: Route) {
    const request = route.request();

    const kind = classifyRequest({
      headers: request.headers(),
      resourceType: request.resourceType(),
      url: request.url(),
    });

    if (kind === "navigation") {
      const words = await page
        .waitForFunction(shownWords, destination, { polling: "raf", timeout: PREFETCH_GRACE_MS })
        .then(
          async (handle) => (await handle.jsonValue()) || null,
          () => null,
        );

      waited ||= words === null;
      shown ??= words;
    }

    await route.fallback();
  }

  const matches = (url: URL) => pathOf(url) === destination;
  await page.route(matches, hold);

  return {
    release: async () => {
      await page.unroute(matches, hold);
      const settled = await page.evaluate(shownWords, destination).catch((): false => false);
      const partial = shown !== null && (settled === false || shown < settled * SHOWN_SHARE);
      return { waited: waited || partial };
    },
  };
}
