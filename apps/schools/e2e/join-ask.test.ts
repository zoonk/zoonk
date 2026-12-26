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

  await page.goto("/today");

  await page.getByRole("link", { name: /Max Stray says they work here/u }).click();

  const sheet = page.getByRole("dialog", { name: "Max Stray" });

  await expect(sheet.getByText(asked.email)).toBeVisible();
  await expect(sheet.getByRole("combobox", { name: "Works here as" })).toHaveValue("teacher");
  await expect(sheet.getByRole("button", { name: "Invite" })).toBeEnabled();
});
