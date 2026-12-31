import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { seededClassId } from "../../../packages/core/src/schools/seed/seeded-ids";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

test("a teacher checks both class reports without showing accounts or XP", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });
  const key = uniqueTag();

  await makeSchool({
    classes: [SIXTH_GRADE],
    key,
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  await page.goto(`/classes/${seededClassId(key, "6A")}/language`);
  await page.getByRole("button", { exact: true, name: "Spanish" }).click();

  await expect(
    page.getByRole("button", { name: "Yes, find where each student starts" }),
  ).toBeVisible();

  await page.goto("/classes/duolingo");

  await page
    .getByLabel("Class reports")
    .setInputFiles(
      ["Blue", "Yellow"].map((room, index) => ({
        buffer: Buffer.from(
          `Full name,Classroom,Username,Language,Time Spent Learning,Total XP,Email\n${index === 0 ? "Mia Wong" : "Sofia Silva"},${room},discardme,Spanish,1h 00m,5352,discardme@example.test`,
        ),
        mimeType: "text/csv",
        name: `${room}.csv`,
      })),
    );

  await page.getByLabel("How many weeks do they cover?").fill("2");
  await page.getByRole("button", { name: "Check the classes" }).click();

  await expect(page.getByRole("heading", { exact: true, name: "Blue" })).toBeVisible();
  await expect(page.getByRole("heading", { exact: true, name: "Yellow" })).toBeVisible();
  await expect(page.getByText("Nobody gets a message.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/discardme|5352/u);
});
