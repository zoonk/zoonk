import { type Page } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { isAppKept, isKept } from "./kept-on-device";
import { signInStudent } from "./student";
import { signInMathTeacher, signInTeacher } from "./teacher";

const QUESTIONS = [
  { answers: ["15 meters", "9 meters"], text: "2 kites need 6 meters of string. What do 5 need?" },
  { answers: ["8 cups", "5 cups"], text: "One jug takes 4 cups. What do 2 jugs take?" },
] as const;

/** A new test with two questions of the teacher's own, the first answer of each the right one. */
async function writeTest(page: Page, { classId }: { classId: string }): Promise<string> {
  await page.goto(`/classes/${classId}/give?make=test`);
  await page.getByRole("button", { name: "Write them" }).click();

  for (const [index, { answers, text }] of QUESTIONS.entries()) {
    /* oxlint-disable no-await-in-loop -- A teacher writes one question after another. */
    if (index === 0) {
      await page.getByRole("button", { name: "Write a question" }).click();
    } else {
      await page.getByRole("button", { exact: true, name: "Add a question" }).click();
      await page.getByRole("button", { name: "Write your own" }).click();
    }

    await page.getByRole("textbox", { exact: true, name: "What do you ask?" }).fill(text);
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
  await page.getByRole("link", { name: "Read their papers" }).click();

  await page
    .locator("input[type=file]")
    .setInputFiles({ buffer: file, mimeType: "application/pdf", name: "pile.pdf" });

  // Nobody wrote on them, and a student who wasn't there gets no zero without a person saying so.
  for (const { number } of enrollments) {
    /* oxlint-disable no-await-in-loop -- One sheet after another, as they're asked about. */
    await expect(page.getByRole("heading", { name: `Was Student ${number} here?` })).toBeVisible();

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

test("a test by cards goes on where it was when its page opens again with no signal", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context });
  await db.update(tables.schools).set({ place: "GB" }).where(eq(tables.schools.id, schoolId));

  await page.goto("/today");

  await expect(page.getByRole("link", { name: "Take attendance" })).toBeVisible();

  await expect.poll(() => isAppKept(page)).toBe(true);

  await writeTest(page, { classId });
  await page.getByRole("button", { name: "Change it" }).click();
  await page.getByRole("switch", { name: "Answer together, with cards" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Give it to 6A" }).click();
  await page.getByRole("link", { name: "Ask with cards" }).click();
  await page.getByRole("button", { name: "Start" }).click();

  await expect(page.getByText(QUESTIONS[0].text)).toBeVisible();
  await expect.poll(() => isKept(page, "room:")).toBe(true);

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByText(QUESTIONS[0].text)).toBeVisible();
});

test("a student's answers outlive a lost connection, a closed page and a session that ended, and reach the teacher", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  const assignmentId = await writeTest(page, { classId });

  await page.getByRole("radio", { name: "On their screens" }).click();
  await page.getByRole("button", { name: "Give it to 6A" }).click();

  await expect(page.getByRole("button", { name: "Give it to 6A" })).toBeHidden();

  const tablet = await browser.newContext({ baseURL });
  const personId = enrollments[0]?.personId ?? "";
  await signInStudent({ baseURL, context: tablet, personId, schoolId });

  const moveSessionEnd = (day: string) =>
    db
      .update(tables.schoolSessions)
      .set({ endsAt: new Date(day) })
      .where(eq(tables.schoolSessions.personId, personId));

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

  await expect(page.getByText("100%")).toBeVisible();

  await tablet.close();
});

test("a topic found for a test never shows or adds another topic's questions", async ({
  baseURL,
  context,
  page,
}) => {
  const question = "Which strip is folded in half?";
  const { classId, curriculum } = await signInMathTeacher({ baseURL, context, question });

  await page.goto(`/classes/${classId}/give?make=test`);
  await page.getByRole("button", { name: "Your own questions" }).click();
  await page.getByRole("button", { name: "Find one of ours" }).click();

  const field = page.getByRole("textbox", { name: "Type a code or a topic" });
  await field.fill(`${curriculum}.one`);
  await page.getByRole("button", { name: /^Item 1/u }).click();

  await expect(page.getByText(question)).toBeVisible();

  await field.fill(`${curriculum}.one`);

  await expect(page.getByRole("button", { name: /^Item 1/u })).toBeVisible();

  const bank = Promise.withResolvers<null>();

  await page.route(
    (url) => url.pathname.includes("/tests/"),
    async (route) => {
      if (route.request().postData()?.includes("itemId")) {
        await bank.promise;
      }

      await route.continue();
    },
  );

  // Enter goes to what's typed, though what's listed still answers the code before it.
  await field.fill(`${curriculum}.two`);
  await field.press("Enter");

  await expect(page.getByText(`${curriculum}.two`)).toBeVisible();
  await expect(page.getByText(question)).toBeHidden();
  await expect(page.getByRole("button", { name: "Add this question" })).toBeHidden();

  bank.resolve(null);

  await expect(page.getByRole("button", { name: /^Make/u })).toBeVisible();
  await expect(page.getByText(question)).toBeHidden();
});
