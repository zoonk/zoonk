import { type Browser, type Locator, type Page } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { startOwnQuestion } from "./own-question";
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
    await startOwnQuestion(page, text);
    await page.getByRole("textbox", { name: "Answer A" }).fill(answers[0] ?? "");
    await page.getByRole("textbox", { name: "Answer B" }).fill(answers[1] ?? "");
    await page.getByRole("button", { name: "Add to the test" }).click();

    await expect(page.getByRole("list", { name: "Questions" })).toContainText(text);
    /* oxlint-enable no-await-in-loop */
  }

  return page.url().split("/").at(-1) ?? "";
}

/** Gives the test on the screen. A student starts it, loses the connection, answers, and comes back later in a new page. */
async function answerWithNoConnection({
  answer,
  assignmentId,
  baseURL,
  browser,
  enrollments,
  findField,
  page,
  schoolId,
}: Pick<Awaited<ReturnType<typeof signInTeacher>>, "enrollments" | "schoolId"> & {
  answer: (field: Locator) => Promise<void>;
  assignmentId: string;
  baseURL: string | undefined;
  browser: Browser;
  /** Where the question on the screen is answered. */
  findField: (student: Page) => Locator;
  page: Page;
}) {
  await page.getByRole("radio", { name: "On screens" }).click();
  await page.getByRole("button", { exact: true, name: "Give it" }).click();

  await expect(page.getByRole("button", { exact: true, name: "Give it" })).toBeHidden();

  const tablet = await browser.newContext({ baseURL });
  const personId = enrollments[0]?.personId ?? "";
  await signInStudent({ baseURL, context: tablet, personId, schoolId });

  const student = await tablet.newPage();
  await student.goto(`/test/${assignmentId}`);
  await student.getByRole("button", { exact: true, name: "Start" }).click();

  await expect(findField(student)).toBeVisible();

  await tablet.setOffline(true);
  await answer(findField(student));

  await expect(student.getByText("No connection")).toBeVisible();

  await student.close();
  await tablet.setOffline(false);

  const again = await tablet.newPage();
  await again.goto(`/test/${assignmentId}`);

  return { again, personId, tablet };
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
    await expect(
      page.getByRole("main").getByText(`Student ${number}`, { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Left it blank" }).click();
    /* oxlint-enable no-await-in-loop */
  }

  // The sheets printed with no name are spares, and nobody is asked about those.
  await expect(page.getByRole("link", { name: "See how it went" })).toBeVisible();

  const listWorks = () =>
    asSchool(schoolId, (client) =>
      client.query.works.findMany({
        columns: { enrollmentId: true },
        where: { assignmentId },
        with: { answers: { columns: { id: true } } },
      }),
    );

  await expect.poll(listWorks).toHaveLength(enrollments.length);

  const works = await listWorks();

  expect(new Set(works.map(({ enrollmentId }) => enrollmentId))).toStrictEqual(
    new Set(enrollments.map(({ id }) => id)),
  );

  expect(works.map(({ answers }) => answers.length)).toStrictEqual(
    enrollments.map(() => QUESTIONS.length),
  );
});

test("a student's answers outlive a lost connection, a closed page and a session that ended, and reach the teacher", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  const assignmentId = await writeTest(page, { classId });

  const { again, personId, tablet } = await answerWithNoConnection({
    answer: (field) => field.click(),
    assignmentId,
    baseURL,
    browser,
    enrollments,
    findField: (student) => student.getByRole("radio", { name: /15 meters|8 cups/u }),
    page,
    schoolId,
  });

  const moveSessionEnd = (day: string) =>
    db
      .update(tables.schoolSessions)
      .set({ endsAt: new Date(day) })
      .where(eq(tables.schoolSessions.personId, personId));

  const answer = again.getByRole("radio", { name: /15 meters|8 cups/u });

  // What the closed page couldn't send is still said here.
  await expect(answer).toBeChecked();

  await again.getByRole("button", { exact: true, name: "Next" }).click();

  await expect(answer).not.toBeChecked();

  // Their session ends on the last question, and what they say then waits for them.
  await moveSessionEnd("2020-01-01");
  await answer.click();

  await expect(again.getByRole("heading", { name: "Log in to continue" })).toBeVisible();
  await expect(again.getByText("Your answers are safe on this device.")).toBeVisible();

  await moveSessionEnd("2099-01-01");
  await again.goto(`/test/${assignmentId}`);

  await expect(answer).toBeChecked();

  await again.getByRole("button", { exact: true, name: "Next" }).click();

  await expect(again.getByText("Every question has an answer")).toBeVisible();

  await again.getByRole("button", { exact: true, name: "Hand in" }).click();

  await expect(again.getByRole("heading", { name: "Handed in" })).toBeVisible();

  await page.reload();

  await expect(page.getByText("2/2")).toBeVisible();

  await tablet.close();
});

test("what a student wrote with no connection is what they see when they come back", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  await page.goto(`/classes/${classId}/give`);
  await page.getByRole("button", { exact: true, name: "New test" }).click();
  await startOwnQuestion(page, "Why do kites fly?");
  await page.getByRole("button", { exact: true, name: "Writing it" }).click();
  await page.getByRole("textbox", { name: "A good answer" }).fill("Wind pushes them up.");
  await page.getByRole("button", { name: "Add to the test" }).click();

  await expect(page.getByRole("list", { name: "Questions" })).toContainText("Why do kites fly?");

  const { again, tablet } = await answerWithNoConnection({
    answer: (field) => field.fill("The wind lifts them."),
    assignmentId: page.url().split("/").at(-1) ?? "",
    baseURL,
    browser,
    enrollments,
    findField: (student) => student.getByRole("textbox", { name: "Your answer" }),
    page,
    schoolId,
  });

  await expect(again.getByRole("textbox", { name: "Your answer" })).toHaveValue(
    "The wind lifts them.",
  );

  await tablet.close();
});
