import { type Page } from "@playwright/test";

/** Time for a late font or picture after the network goes quiet. */
export const DEMO_SETTLE_MS = 800;

/**
 * A screen that opens on a step before the one it shows, such as a result's stars before its
 * feedback, says how many times to press Enter, the product's own way to the next step. One that then
 * goes on by itself, such as a lesson that hears notes, names the element that says it's there.
 */
export async function pressThrough(page: Page) {
  const marker = page.locator("[data-still-enter]").first();
  const marked = (await marker.count()) > 0;
  // Read at once: the first press can take the marker away.
  const { presses, until } = marked
    ? await marker.evaluate(({ dataset }) => ({
        presses: Number(dataset.stillEnter),
        until: dataset.stillUntil,
      }))
    : { presses: 0, until: undefined };

  for (let press = 0; press < presses; press += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each press waits for the step it opens.
    await page.keyboard.press("Enter");
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await page.waitForTimeout(DEMO_SETTLE_MS);
  }

  if (until) {
    await page.locator(until).waitFor();
    await page.waitForTimeout(DEMO_SETTLE_MS);
  }
}
