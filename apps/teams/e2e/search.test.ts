import { expect, test } from "@zoonk/e2e/fixtures";
import { openShop } from "./_test-utils/shop";

test("a lead finds somebody of theirs with the keyboard alone, and Esc gives the page back", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const other = await browser.newContext();
  const { company, worker } = await openShop({ baseURL, lead: context, worker: other });
  const box = page.getByRole("button", { name: "Search…" });
  const palette = page.getByRole("dialog", { name: "Search" });

  await page.goto(`/c/${company}`);
  await box.click();

  await expect(palette.getByRole("option", { name: "My team" })).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(palette).toBeHidden();
  await expect(box).toBeFocused();

  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type(worker);

  await expect(palette.getByRole("option", { name: worker })).toBeVisible();

  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { name: worker })).toBeVisible();
  await expect(palette).toBeHidden();

  await other.close();
});
