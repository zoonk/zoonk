import { expectHydrated } from "@zoonk/e2e/hydration";
import { translatePage } from "@zoonk/e2e/page-translation";
import { expect, test } from "./fixtures";

test("a page the browser translates keeps working when React replaces the translated text", async ({
  userWithoutProgress: page,
}) => {
  await page.goto("/profile");
  await expectHydrated(page.getByRole("textbox", { exact: true, name: "Name" }));
  await translatePage(page);

  // The certificate's name is bare text, which React replaces itself with each letter typed.
  await page.getByRole("textbox", { exact: true, name: "[Name]" }).fill("a".repeat(151));

  await expect(page.getByText("[Use ][150][ characters or fewer.]")).toBeVisible();
});
