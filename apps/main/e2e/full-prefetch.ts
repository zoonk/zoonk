import { type Page } from "./fixtures";

/**
 * `instant()` assumes the link's prefetch already finished, and Next.js starts a link's full prefetch
 * after its segments, so a tap that only waits for hydration can come first and get the shell alone.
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
