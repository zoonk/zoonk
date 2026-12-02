import { expectHydrated } from "@zoonk/e2e/hydration";
import { expect, test } from "./fixtures";

const MISSING_COURSE = "/b/zoonk/c/light-waves-for-beginners";

test("searches what a missing course's link was after, for a visitor", async ({ page }) => {
  await page.goto(MISSING_COURSE);

  await expect(page.getByRole("heading", { name: "This page isn't here" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Explore courses" })).toHaveAttribute(
    "href",
    "/courses",
  );

  // A 404 found while the page streams is drawn again in the browser, which drops a press made before.
  const search = page.getByRole("button", { name: "Search for light waves for beginners" });
  await expectHydrated(search);
  await search.click();

  await expect(
    page.getByRole("dialog", { name: "Search or ask" }).getByLabel("Search or ask"),
  ).toHaveValue("light waves for beginners");
});

test("searches what a missing course's link was after, for a learner", async ({
  userWithoutProgress: page,
}) => {
  await page.goto(MISSING_COURSE);

  // A 404 found while the page streams is drawn again in the browser, which drops a press made before.
  const search = page.getByRole("button", { name: "Search for light waves for beginners" });
  await expectHydrated(search);
  await search.click();

  await expect(
    page.getByRole("dialog", { name: "Search or ask" }).getByLabel("Search or ask"),
  ).toHaveValue("light waves for beginners");
});
