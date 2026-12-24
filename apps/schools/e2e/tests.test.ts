import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInStudent } from "./student";
import { signInTeacher } from "./teacher";

const QUESTIONS = [
  { answers: ["15 meters", "9 meters"], text: "2 kites need 6 meters of string. What do 5 need?" },
  { answers: ["8 cups", "5 cups"], text: "One jug takes 4 cups. What do 2 jugs take?" },
];

/** A new test with two questions of the teacher's own, the first answer of each the right one. */
async function writeTest(page: Page, { classId }: { classId: string }): Promise<string> {
  await page.goto(`/classes/${classId}/give`);
  await page.getByRole("button", { exact: true, name: "New test" }).click();

  for (const { answers, text } of QUESTIONS) {
    /* oxlint-disable no-await-in-loop -- A teacher writes one question after another. */
    await page.getByRole("button", { exact: true, name: "Question" }).click();
    await page.getByRole("button", { name: "Write your own" }).click();
    await page.getByRole("textbox", { exact: true, name: "Question" }).fill(text);
    await page.getByRole("textbox", { name: "Answer A" }).fill(answers[0] ?? "");
    await page.getByRole("textbox", { name: "Answer B" }).fill(answers[1] ?? "");
    await page.getByRole("button", { name: "Add to the test" }).click();

    await expect(page.getByRole("list", { name: "Questions" })).toContainText(text);
    /* oxlint-enable no-await-in-loop */
  }

  return page.url().split("/").at(-1) ?? "";
}

test("a set printed for the class is read back from a scanner's file, every sheet as its student's", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });

  await page.addInitScript(() => {
    globalThis.print = () => {
      document.documentElement.dataset.printed = "";
    };
  });

  const assignmentId = await writeTest(page, { classId });
  await page.getByRole("button", { name: "Print 3 tests" }).click();

  await expect(page.locator("html[data-printed]")).toBeAttached();

  // The very file the browser would print, questions, sheets and key, as a school's scanner gives it back.
  const file = await page.pdf({ preferCSSPageSize: true });
  await page.evaluate(() => globalThis.dispatchEvent(new Event("afterprint")));
  await page.getByRole("link", { name: "Read the tests" }).click();

  await page
    .locator("input[type=file]")
    .setInputFiles({ buffer: file, mimeType: "application/pdf", name: "pile.pdf" });

  // Nobody wrote on them, and a student who wasn't there gets no zero without a person saying so.
  for (const { number } of enrollments) {
    /* oxlint-disable no-await-in-loop -- One sheet after another, as they're asked about. */
    await expect(page.getByText(`Student ${number}`, { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Left it blank" }).click();
    /* oxlint-enable no-await-in-loop */
  }

  // The sheets printed with no name are spares, and nobody is asked about those.
  await expect(page.getByRole("link", { name: "See how it went" })).toBeVisible();

  const listWorks = () =>
    asSchool(schoolId, (db) =>
      db.work.findMany({
        select: { _count: { select: { answers: true } }, enrollmentId: true },
        where: { assignmentId },
      }),
    );

  await expect.poll(listWorks).toHaveLength(enrollments.length);

  const works = await listWorks();

  expect(new Set(works.map(({ enrollmentId }) => enrollmentId))).toStrictEqual(
    new Set(enrollments.map(({ id }) => id)),
  );

  expect(works.map(({ _count }) => _count.answers)).toStrictEqual(
    enrollments.map(() => QUESTIONS.length),
  );
});

test("a student's answers outlive a lost connection and a closed page, and reach the teacher", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  const assignmentId = await writeTest(page, { classId });

  await page.getByRole("radio", { name: "Screens" }).click();
  await page.getByRole("button", { exact: true, name: "Give it" }).click();

  await expect(page.getByRole("button", { exact: true, name: "Give it" })).toBeHidden();

  // Students are in once two people are named to answer them.
  await asSchool(schoolId, async (db) => {
    const people = await db.schoolPerson.findMany({ select: { id: true }, take: 2 });

    await prisma.school.update({
      data: { settings: { helpers: people.map(({ id }) => id) } },
      where: { id: schoolId },
    });
  });

  const tablet = await browser.newContext({ baseURL });

  await signInStudent({
    baseURL,
    context: tablet,
    personId: enrollments[0]?.personId ?? "",
    schoolId,
  });

  const student = await tablet.newPage();
  await student.goto(`/test/${assignmentId}`);
  await student.getByRole("button", { exact: true, name: "Start" }).click();

  await expect(student.getByRole("radio")).toHaveCount(2);

  await tablet.setOffline(true);
  await student.getByRole("radio", { name: /15 meters|8 cups/u }).click();

  await expect(student.getByText("No connection")).toBeVisible();

  await student.close();
  await tablet.setOffline(false);

  const again = await tablet.newPage();
  await again.goto(`/test/${assignmentId}`);
  await again.getByRole("radio", { name: /15 meters|8 cups/u }).click();
  await again.getByRole("button", { exact: true, name: "Next" }).click();

  // The first page's answer went by itself, so only what this page opened on was left.
  await expect(again.getByText("Every question has an answer")).toBeVisible();

  await again.getByRole("button", { exact: true, name: "Hand in" }).click();

  await expect(again.getByRole("heading", { name: "Handed in" })).toBeVisible();

  await page.reload();

  await expect(page.getByText("2/2")).toBeVisible();

  await tablet.close();
});
