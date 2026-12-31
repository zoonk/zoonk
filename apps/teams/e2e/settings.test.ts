import { expect, test } from "@zoonk/e2e/fixtures";
import { openOwnCompany } from "./_test-utils/own-company";

test("a role opens beside the settings, keeps the list there and leads back", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const settings = `/c/${company}/settings`;
  const list = page.getByRole("navigation", { name: "Settings" });

  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto(settings);

  await expect(page.getByRole("heading", { name: "Company" })).toBeVisible();
  await expect(list.getByRole("link", { name: "Company" })).toHaveAttribute("aria-current", "page");

  await list.getByRole("link", { name: "Who does what" }).click();
  await page.getByRole("link", { name: /^Owns it/u }).press("Enter");

  const role = page.getByRole("heading", { name: "Owns it" });

  await expect(role).toBeFocused();
  await expect(page.getByRole("button", { name: "Remove Maya Torres" })).toBeVisible();

  await expect(list.getByRole("link", { name: "Who does what" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(new RegExp(`${settings}/roles$`, "u"));
  await expect(list).toBeVisible();

  await page.goto(`${settings}/signing-in`);

  await expect(page).toHaveURL(new RegExp(`/c/${company}/people/link$`, "u"));
});

test("on a phone the list is the page, and what's picked takes its place", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const list = page.getByRole("navigation", { name: "Settings" });

  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto(`/c/${company}/settings`);

  await expect(page.getByRole("heading", { name: "Company" })).toBeHidden();

  await list.getByRole("link", { name: "Company" }).click();

  await expect(page.getByRole("heading", { name: "Company" })).toBeVisible();
  await expect(list).toBeHidden();

  await page.getByRole("link", { name: "Back to Settings" }).click();

  await expect(list).toBeVisible();
});
