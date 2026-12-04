import { type Page, type Route } from "@playwright/test";
import { classifyRequest, pathOf } from "./requests.mts";

/** As long as a learner waits on a tap before it reads as slow: past it, the page needed the server. */
const PREFETCH_GRACE_MS = 1000;

function showsPage(destination: string): boolean {
  if (location.pathname + location.search !== destination) {
    return false;
  }

  const main = document.querySelector("main");

  if (!main) {
    return false;
  }

  const skeleton = [...main.querySelectorAll('[data-slot="skeleton"]')].some(
    (element) => element.checkVisibility() && element.getClientRects().length > 0,
  );

  // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- Only `innerText` skips the router's hidden pages (`display: none`), which `textContent` would count.
  return !skeleton && main.innerText.trim().length > 0;
}

/**
 * Next sends a request for the page on every tap, for what the page keeps for the navigation, even
 * when its prefetch already drew it. So the tap's request for its page waits until the page shows
 * without it: a page that never does within the grace needed the server.
 */
export async function holdNavigationRequest({ page, to }: { page: Page; to: string }) {
  const destination = pathOf(to);
  let waited = false;

  async function hold(route: Route) {
    const request = route.request();

    const kind = classifyRequest({
      headers: request.headers(),
      resourceType: request.resourceType(),
      url: request.url(),
    });

    if (kind === "navigation") {
      const shown = await page
        .waitForFunction(showsPage, destination, { polling: "raf", timeout: PREFETCH_GRACE_MS })
        .then(
          () => true,
          () => false,
        );

      waited ||= !shown;
    }

    await route.fallback();
  }

  const matches = (url: URL) => pathOf(url) === destination;
  await page.route(matches, hold);

  return {
    release: async () => {
      await page.unroute(matches, hold);
      return { waited };
    },
  };
}
