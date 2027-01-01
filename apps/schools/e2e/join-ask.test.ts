import { foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { userFixture } from "../../../packages/testing/src/fixtures/users";
import { signInTeacher } from "./teacher";

test("somebody who asks to join is one press from their invitation on Today", async ({
  baseURL,
  context,
  page,
}) => {
  const { schoolId } = await signInTeacher({ baseURL, context, isPrincipal: true });
  const asked = await userFixture({ name: "Max Stray" });

  await asSchool(schoolId, (db) =>
    db.insert(tables.schoolJoinAsks).values({ userId: asked.id }).returning().then(foundRow),
  );

  // What Today puts first is in the whole list too.
  await page.goto("/today/waiting");

  await expect(page.getByRole("link", { name: /Max Stray wants to join/u })).toBeVisible();

  await page.goto("/today");

  await expect(page.getByRole("heading", { name: "Max Stray wants to join" })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Open" }).click();

  const sheet = page.getByRole("dialog", { name: "Max Stray" });

  await expect(sheet.getByText(asked.email)).toBeVisible();
  await expect(sheet.getByRole("combobox", { name: "What do they do?" })).toHaveValue("teacher");

  // A teacher has a subject before they're invited, so nobody gets every subject by accident.
  const invite = sheet.getByRole("button", { name: "Invite" });

  await expect(invite).toBeDisabled();

  await sheet.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Mathematics" });

  await expect(invite).toBeEnabled();
});
