import { type Page, expect } from "@playwright/test";
import { expectHydrated } from "@zoonk/e2e/hydration";

/** Opens the box from a page without the mouse, as its shortcut does. */
export async function openSearchBox(page: Page, address = "/classes") {
  await page.goto(address);

  // The page shows before its scripts hear a key.
  await expectHydrated(page.getByRole("button", { name: "Search or ask…" }));

  const box = page.getByRole("combobox", { name: "Search or ask" });

  // What hears the shortcut can come a moment after the button.
  await expect(async () => {
    if (!(await box.isVisible())) {
      await page.keyboard.press("ControlOrMeta+k");
    }

    await expect(box).toBeVisible({ timeout: 3000 });
  }).toPass();

  return box;
}
