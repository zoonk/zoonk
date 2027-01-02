import { type Page } from "@playwright/test";

/** Its errors, and its calls to our API or to another site. */
export function watchTrouble(page: Page): { calls: string[]; errors: string[] } {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  page.on("request", (request) => {
    const { origin, pathname } = new URL(request.url());

    if (origin !== process.env.E2E_BASE_URL || /^\/(?:api|v1)\//u.test(pathname)) {
      calls.push(request.url());
    }
  });

  return { calls, errors };
}
