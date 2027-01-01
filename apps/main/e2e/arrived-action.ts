import { type Locator, expect } from "@playwright/test";

/**
 * Presses an action that came up on its own. A wait ignores presses in the first moments after its
 * actions changed, since they were meant for what was there before, so this presses until it's gone.
 */
export async function pressArrived(action: Locator, { timeout }: { timeout?: number } = {}) {
  await expect(action).toBeVisible({ timeout });

  await expect(async () => {
    // A press that took can finish after the last check, and then nothing is left to press.
    if (await action.isVisible()) {
      await action.click({ timeout: 1000 });
    }

    await expect(action).toBeHidden({ timeout: 1000 });
  }).toPass();
}
