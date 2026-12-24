import { instant } from "@next/playwright";
import { waitForFullPrefetch } from "@zoonk/e2e/full-prefetch";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";
import { openAs } from "./study-flow";
import { createStudySet } from "./study-set";

/**
 * Under `instant()` nothing the server reads at tap time arrives, so a read that drops out of the
 * page's prefetch leaves the tap on its skeleton.
 */
test.describe("Collection", () => {
  test("opens from the buddy's menu with the learner's glasses", async ({ browser }) => {
    const { user } = await createStudySet();
    const page = await openAs(browser, user);

    try {
      const prefetched = waitForFullPrefetch(page, "/collection");
      await page.goto("/buddy");

      const menu = page.getByRole("heading", { level: 1 }).getByRole("button");
      await expectHydrated(menu);
      await menu.click();

      const collection = page.getByRole("menuitem", { name: "Collection" });

      await expect(collection).toBeVisible();

      await prefetched;

      await instant(page, async () => {
        await collection.click();

        await expect(
          page.getByRole("region", { name: "Glasses" }).getByRole("button").first(),
        ).toBeVisible();
      });

      await expect(page).toHaveURL(/\/collection$/u);
    } finally {
      await page.context().close();
    }
  });
});
