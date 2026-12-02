import { expect, test } from "./fixtures";

const MISSING_COURSE = "/b/zoonk/c/light-waves-for-beginners";

test("searches what a missing course's link was after, for a visitor", async ({ page }) => {
  await page.goto(MISSING_COURSE);

  await expect(page.getByRole("heading", { name: "This page isn't here" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Explore courses" })).toHaveAttribute(
    "href",
    "/courses",
  );

  await page.getByRole("button", { name: "Search for light waves for beginners" }).click();

  await expect(
    page.getByRole("dialog", { name: "Search or ask" }).getByLabel("Search or ask"),
  ).toHaveValue("light waves for beginners");
});

test("searches what a missing course's link was after, for a learner", async ({
  userWithoutProgress: page,
}) => {
  await page.goto(MISSING_COURSE);

  await page.getByRole("button", { name: "Search for light waves for beginners" }).click();

  await expect(
    page.getByRole("dialog", { name: "Search or ask" }).getByLabel("Search or ask"),
  ).toHaveValue("light waves for beginners");
});
