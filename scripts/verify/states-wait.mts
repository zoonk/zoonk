import { type Page } from "@playwright/test";
import { compareLayout, snapshotLayout } from "./states-probe.mts";

const TRANSITION_CAP_MS = 800;
const STILL_MS = 500;
const STILL_TRIES = 8;

export async function settle(page: Page, ms: number) {
  await page.waitForTimeout(ms);

  await page.evaluate(
    async (cap) =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map(async (animation) => animation.finished.catch(() => null)),
        ),
        new Promise((resolve) => {
          setTimeout(resolve, cap);
        }),
      ]),
    TRANSITION_CAP_MS,
  );
}

async function stayedStill(page: Page): Promise<boolean> {
  await page.evaluate(snapshotLayout, "step");
  await page.waitForTimeout(STILL_MS);
  const { moved } = await page.evaluate(compareLayout, "");
  return moved.length === 0;
}

export async function holdStill(page: Page) {
  for (let tries = 0; tries < STILL_TRIES; tries += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Polls one page until a layout read matches the one before it.
    if (await stayedStill(page)) {
      return;
    }
  }
}
