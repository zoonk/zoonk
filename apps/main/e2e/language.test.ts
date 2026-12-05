import { holdScripts } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";

test.describe("Language setting saves the choice", () => {
  test("keeps a language picked before hydration for unprefixed addresses", async ({ page }) => {
    const release = await holdScripts(page);
    await page.goto("/settings/appearance", { waitUntil: "domcontentloaded" });
    await page.getByRole("combobox", { name: "App language" }).selectOption("pt");
    await release();

    await expect(page).toHaveURL(/\/pt\/settings\/appearance$/u);

    await page.goto("/courses");

    await expect(page).toHaveURL(/\/pt\/courses$/u);
  });
});
