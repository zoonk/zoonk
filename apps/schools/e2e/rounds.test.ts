import { db, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInNewPerson } from "./account";
import { runInCore } from "./run-in-core";
import { signInTeacher } from "./teacher";

const QUESTION = "2 kites need 6 meters of string. What do 5 need?";
const DAYS_OPEN = 5;

const toDay = (days: number) =>
  new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, "YYYY-MM-DD".length);

test("a school gives one test to every class, and each teacher picks how without changing what it asks", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, isPrincipal: true });

  await page.goto("/results");
  await page.getByRole("button", { name: "New test" }).click();
  await page.getByRole("button", { exact: true, name: "Days" }).click();
  await page.getByLabel("First day").fill(toDay(-1));
  await page.getByLabel("Last day").fill(toDay(DAYS_OPEN));
  await page.getByRole("button", { exact: true, name: "Save" }).click();
  await page.getByRole("button", { exact: true, name: "Add a test" }).click();
  await page.getByRole("button", { exact: true, name: "Add" }).click();

  // Nobody can be given a test that asks nothing.
  await expect(page.getByRole("button", { name: "Give to 1 class" })).toBeDisabled();

  await page.getByRole("link", { name: /0 questions/u }).click();
  await page.getByRole("button", { exact: true, name: "Add a question" }).click();
  await page.getByRole("button", { name: "Write your own" }).click();
  await page.getByRole("textbox", { exact: true, name: "Your own question" }).fill(QUESTION);
  await page.getByRole("textbox", { name: "Answer A" }).fill("15 meters");
  await page.getByRole("textbox", { name: "Answer B" }).fill("9 meters");
  await page.getByRole("button", { name: "Add to the test" }).click();

  await expect(page.getByRole("list", { name: "Questions" })).toContainText(QUESTION);

  await page.getByRole("link", { exact: true, name: "Done" }).click();
  await page.getByRole("button", { name: "Give to 1 class" }).click();

  await expect(page.getByText("0 of 1 class", { exact: true })).toBeVisible();

  const title = await page.getByRole("heading", { level: 1 }).innerText();
  await runInCore("follow-round.ts", { rowId: page.url().split("/").at(-1), schoolId });

  const phone = await browser.newContext({ baseURL });
  const { id: userId } = await signInNewPerson({ baseURL, context: phone, name: "Theo Park" });

  const personId = await asSchool(schoolId, async (client) => {
    const { id } = await client
      .insert(tables.schoolPeople)
      .values({ givenName: "Theo", searchName: "theo" })
      .returning({ id: tables.schoolPeople.id })
      .then(foundRow);

    await client
      .insert(tables.schoolRoles)
      .values({ classId, personId: id, reach: "schoolClass", role: "teacher" });

    return id;
  });

  await db.insert(tables.schoolLogins).values({ personId, schoolId, userId });

  const teacher = await phone.newPage();
  await teacher.goto("/today");
  await teacher.getByRole("link", { name: title }).click();

  await expect(teacher.getByRole("list", { name: "Questions" })).toContainText(QUESTION);
  await expect(teacher.getByRole("button", { name: "Remove this question" })).toBeHidden();
  await expect(teacher.getByRole("button", { name: "Add a question" })).toBeHidden();

  await teacher.getByRole("radio", { name: "On screens" }).click();
  await teacher.getByRole("button", { exact: true, name: "Give it" }).click();

  await expect(teacher.getByRole("button", { exact: true, name: "Give it" })).toBeHidden();
});
