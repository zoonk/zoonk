import { expect, test } from "./fixtures";
import { asPersona } from "./learn-personas";

test("Practice lists what an exam's learner can go back over, and opens it", async ({
  browser,
}) => {
  await asPersona(browser, { persona: "exam" }, async ({ page }) => {
    await page.setViewportSize({ height: 844, width: 390 });
    await page.goto("/practice");

    const main = page.getByRole("main");

    await expect(main.getByRole("link", { name: /^Mock exam/u })).toBeVisible();
    await expect(main.getByRole("link", { name: /^Your lessons\s*\d+$/u })).toBeVisible();
    await expect(main.getByRole("link", { name: /^Mind maps/u })).toBeVisible();
    await expect(main.getByRole("link", { name: /^Speaking/u })).toHaveCount(0);

    await main.getByRole("link", { name: /^Mistakes notebook\s*\d+$/u }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Mistakes notebook" })).toBeVisible();
  });
});
