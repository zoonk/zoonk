import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { makeSchool } from "./school";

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
  await page.getByRole("main").getByRole("link", { name: "Riverbend School" }).click();

  const name = page.getByRole("textbox", { name: "Name" });

  await expect(name).toHaveValue("Riverbend School");

  await name.fill("Riverbend Day School");
  await page.getByRole("radio", { exact: true, name: "Green" }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: /Riverbend Day School/u })).toBeVisible();

  await page.reload();

  await expect(name).toHaveValue("Riverbend Day School");
  await expect(page.getByRole("radio", { exact: true, name: "Green" })).toBeChecked();
});

test("a teacher has no settings, in the menu or at their address", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Grace Lin" });

  await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    name: "Riverbend School",
    staff: [{ email, name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" }],
  });

  await page.goto("/today");

  await expect(page.getByRole("button", { name: /Riverbend School/u })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await page.goto("/settings/school");

  await expect(page.getByRole("textbox", { name: "Name" })).toHaveCount(0);
});
