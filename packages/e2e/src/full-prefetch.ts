import { type Page } from "@playwright/test";

/**
 * `instant()` assumes the link's prefetch already finished, and Next.js starts a link's full prefetch
 * after its segments, so a tap that only waits for hydration can come first and get the shell alone.
 * Start it before `page.goto`: another link to the same page can prefetch it as soon as the page
 * hydrates, and Next.js doesn't fetch it again for the link the test taps.
 */
export async function waitForFullPrefetch(page: Page, pathname: string) {
  const response = await page.waitForResponse((candidate) => {
    const headers = candidate.request().headers();

    return (
      new URL(candidate.url()).pathname === pathname &&
      Boolean(headers["next-router-prefetch"]) &&
      !headers["next-router-segment-prefetch"]
    );
  });

  await response.finished();
}

/** A static page's full prefetch arrives as its own segment, the one a default `Link` leaves empty. */
export async function waitForStaticPagePrefetch(page: Page, pathname: string) {
  const response = await page.waitForResponse((candidate) => {
    const segment = candidate.request().headers()["next-router-segment-prefetch"];

    return (
      new URL(candidate.url()).pathname === pathname && Boolean(segment?.endsWith("/__PAGE__"))
    );
  });

  await response.finished();
}
