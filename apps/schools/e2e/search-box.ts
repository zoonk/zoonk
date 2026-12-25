import { type Page } from "@playwright/test";
import { expectHydrated } from "@zoonk/e2e/hydration";

/** Opens the box from a page without the mouse, as its shortcut does. */
export async function openSearchBox(page: Page, address = "/classes") {
  await page.goto(address);

  // The page shows before its scripts hear a key.
  await expectHydrated(page.getByRole("button", { name: "Search or ask…" }));

  await page.keyboard.press("ControlOrMeta+k");
  return page.getByRole("combobox", { name: "Search or ask" });
}
