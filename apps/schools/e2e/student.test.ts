import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInStudent } from "./student";
import { signInTeacher } from "./teacher";

test("what a student hands in reaches the teacher, whose words come back", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  const { personId = "" } = enrollments[0] ?? {};

  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { name: "Give work" }).click();
  await page.getByRole("link", { name: "Something to hand in" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("A plant in the dark");
  await page.getByRole("button", { name: "Any day" }).click();
  await page.getByRole("button", { name: "Give it" }).click();

  await expect(page.getByRole("link", { name: "A plant in the dark" })).toBeVisible();

  const tablet = await browser.newContext({ baseURL });
  await signInStudent({ baseURL, context: tablet, personId, schoolId });
  const student = await tablet.newPage();

  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();
  await student.getByRole("textbox", { name: "Your answer" }).fill("It went pale and fell over.");
  await student.getByRole("button", { name: "Hand it in" }).click();

  await expect(student.getByText("Your teacher has it")).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "A plant in the dark" }).click();
  await page.getByRole("link", { name: "Check 1" }).click();

  await expect(page.getByText("It went pale and fell over.")).toBeVisible();

  await page.getByRole("textbox", { name: "Words for Student 1" }).fill("Why do you think so?");
  await page.getByRole("button", { name: "Another try" }).click();
  await page.getByRole("link", { name: "Done" }).click();

  await student.goto("/today");
  await student.getByRole("link", { name: "Start" }).click();

  await expect(student.getByText("Why do you think so?")).toBeVisible();

  await expect(student.getByRole("textbox", { name: "Your answer" })).toHaveValue(
    "It went pale and fell over.",
  );

  await tablet.close();
});

test("a student who asks for someone sees they know, and that person sees who asked", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { enrollments, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  const { personId = "" } = enrollments[0] ?? {};

  // The teacher here is the one the school named.
  await asSchool(schoolId, async (db) => {
    const teacher = await db.schoolPerson.findFirstOrThrow({ where: { givenName: "Grace" } });

    await prisma.school.update({
      data: { settings: { helpers: [teacher.id] } },
      where: { id: schoolId },
    });
  });

  const tablet = await browser.newContext({ baseURL });
  await signInStudent({ baseURL, context: tablet, personId, schoolId });
  const student = await tablet.newPage();
  await student.goto("/talk");
  await student.getByRole("button", { name: /find me/u }).click();

  await expect(student.getByRole("status")).toContainText("Grace");

  await page.goto("/today");
  await page.getByRole("link", { name: "See who" }).click();
  await page.getByRole("button", { name: "I’m going" }).click();
  await student.reload();

  await expect(student.getByText("Grace is coming to find you")).toBeVisible();

  await page.getByRole("button", { name: "We talked" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await tablet.close();
});
