import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

test("the principal renames the school and picks its color, and the menu shows both", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });

  await makeSchool({
    classes: [],
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  await page.goto("/today");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("main").getByRole("link", { exact: true, name: "School" }).click();

  const name = page.getByRole("textbox", { name: "Name" });

  await expect(name).toHaveValue("Riverbend School");

  await page.getByRole("radio", { exact: true, name: "Green" }).click();
  await name.fill("Riverbend Day School");
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: /Riverbend Day School/u })).toBeVisible();

  await page.reload();

  await expect(name).toHaveValue("Riverbend Day School");
  await expect(page.getByRole("radio", { exact: true, name: "Green" })).toBeChecked();
});

test("on a computer each setting opens beside the list, which stays where it was", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });

  await makeSchool({
    classes: [SIXTH_GRADE],
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  await page.setViewportSize({ height: 520, width: 1280 });
  await page.goto("/settings");

  const main = page.getByRole("main");
  const last = main.getByRole("link", { exact: true, name: "Plan" });

  // The first one is open before any is picked.
  await expect(main.getByRole("textbox", { name: "Name" })).toHaveValue("Riverbend School");

  await last.scrollIntoViewIfNeeded();
  const place = await last.boundingBox();
  await main.getByRole("link", { exact: true, name: "Records" }).click();
  await main.getByRole("link", { name: "Who did what" }).click();

  await expect(main.getByRole("heading", { name: "Who did what" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Settings" })).toBeAttached();
  await expect(main.getByRole("link", { name: "Back to Settings" })).toHaveCount(0);
  expect(await last.boundingBox()).toStrictEqual(place);

  await page.setViewportSize({ height: 844, width: 390 });

  await expect(last).toBeHidden();

  await main.getByRole("link", { name: "Back to Settings" }).click();

  await expect(last).toBeVisible();
  await expect(main.getByRole("textbox", { name: "Name" })).toHaveCount(0);
});

test("a teacher has no settings, in the menu or at their address", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Grace Lin" });

  await makeSchool({
    classes: [SIXTH_GRADE],
    name: "Riverbend School",
    staff: [{ email, name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" }],
  });

  await page.goto("/today");

  await expect(page.getByRole("button", { name: /Riverbend School/u })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await page.goto("/settings/school");

  await expect(page.getByRole("textbox", { name: "Name" })).toHaveCount(0);
});
