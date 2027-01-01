import { type Page } from "@playwright/test";
import { eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInTeacher } from "./teacher";

/** What a spreadsheet puts on the clipboard: a mark, a blank, somebody absent, and a decimal with a comma. */
const PASTED = "80\n\nabs\n91,4";

const countMarks = (schoolId: string) => asSchool(schoolId, (db) => db.$count(tables.marks));

async function addColumn(page: Page, title: string) {
  await page.getByRole("button", { name: /^(?:Enter grades|Add something to grade)$/u }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(title);
  await page.getByRole("button", { exact: true, name: "Add" }).click();

  await expect(page.getByRole("columnheader", { name: title })).toBeVisible();
}

test("a teacher types a column of marks, pastes another, and finds the results after a reload", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, students: 4 });
  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { exact: true, name: "Grades" }).click();

  await addColumn(page, "Quiz");
  await page.getByRole("textbox", { name: "Student 1, Quiz" }).click();

  // Enter goes down the class, as in a spreadsheet.
  for (const mark of ["70", "60", "90", "50"]) {
    // oxlint-disable-next-line no-await-in-loop -- Typed one after another.
    await page.keyboard.type(mark);
    // oxlint-disable-next-line no-await-in-loop -- See above.
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("button", { name: "Student 1, Semester 70" }).getByText("70", { exact: true }),
  ).toBeVisible();

  await addColumn(page, "Test");
  await page.getByRole("textbox", { name: "Student 1, Test" }).focus();

  await page.evaluate((text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", text);

    document.activeElement?.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
    );
  }, PASTED);

  await expect(page.getByText("2 grades pasted")).toBeVisible();

  const results = async () => {
    // 70 and 80. Then the two with nothing in the second column, who keep their first mark alone.
    await expect(
      page.getByRole("button", { name: "Student 1, Semester 75" }).getByText("75", { exact: true }),
    ).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Student 2, Semester 60" }).getByText("60", { exact: true }),
    ).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Student 3, Semester 90" }).getByText("90", { exact: true }),
    ).toBeVisible();
    // 50 and 91: this school's marks have no decimals.
    await expect(
      page.getByRole("button", { name: "Student 4, Semester 71" }).getByText("71", { exact: true }),
    ).toBeVisible();
  };

  await results();

  // Everything typed is sent behind the teacher, so the page is read again once nothing is on its way.
  await expect(
    page.getByRole("button", { name: "Ask Student 2 and Student 3 for “Test”" }),
  ).toBeVisible();

  await expect.poll(() => countMarks(schoolId)).toBe(6);

  await page.reload();
  await results();
});

test("the grade a teacher typed last is the one that's saved when an earlier try is lost", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, students: 1 });
  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { exact: true, name: "Grades" }).click();
  await addColumn(page, "Quiz");

  const quiz = page.getByRole("textbox", { name: "Student 1, Quiz" });

  await expect(quiz).toBeVisible();

  const line = Promise.withResolvers<null>();

  // The first save never gets an answer, and is lost only after she has typed another grade.
  let isLost = false;

  await page.route("**", async (route) => {
    // Pages the browser fetches ahead go through, or one of them is lost in place of the grade.
    if (isLost || route.request().method() !== "POST") {
      await route.fallback();
      return;
    }

    isLost = true;
    await line.promise;
    await route.abort();
  });

  const isSending = page.waitForRequest((request) => request.method() === "POST");
  await quiz.fill("70");
  await quiz.press("Enter");
  await isSending;
  await quiz.fill("90");
  await quiz.press("Enter");
  line.resolve(null);

  await page.getByRole("button", { name: "Try again" }).click();

  await expect
    .poll(() => asSchool(schoolId, (db) => db.query.marks.findMany({ columns: { number: true } })))
    .toStrictEqual([{ number: 90 }]);

  await expect(quiz).toHaveValue("90");
});

test("Enter goes past a student who left to the next one with a box", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, students: 3 });

  await asSchool(schoolId, async (db) => {
    const { id } = foundRow(
      await db.query.enrollments.findFirst({ where: { person: { givenName: "Student 2" } } }),
    );

    await db
      .update(tables.enrollments)
      .set({ endsOn: new Date(Date.now() - 3 * MS_PER_DAY), whyEnded: "left" })
      .where(eq(tables.enrollments.id, id));
  });

  await page.goto(`/classes/${classId}/grades`);
  await addColumn(page, "Quiz");
  await page.getByRole("textbox", { name: "Student 1, Quiz" }).click();
  await page.keyboard.type("70");
  await page.keyboard.press("Enter");
  await page.keyboard.type("90");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("textbox", { name: "Student 3, Quiz" })).toHaveValue("90");
});

test("a grade typed while an earlier one is read back stays on screen", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, students: 2 });
  await page.goto(`/classes/${classId}/grades`);
  await addColumn(page, "Quiz");

  const [reading, saving] = [Promise.withResolvers<null>(), Promise.withResolvers<null>()];
  let saves = 0;

  await page.route("**", async (route) => {
    const request = route.request();

    if (request.method() === "POST") {
      saves += 1;
      await (saves > 1 && saving.promise);
    } else if (request.headers().rsc && !request.headers()["next-router-prefetch"]) {
      await reading.promise;
    }

    await route.fallback();
  });

  const isReading = page.waitForRequest(
    (request) =>
      request.method() === "GET" &&
      Boolean(request.headers().rsc) &&
      !request.headers()["next-router-prefetch"],
  );

  await page.getByRole("textbox", { name: "Student 1, Quiz" }).fill("70");
  await page.keyboard.press("Enter");
  await isReading;
  await page.getByRole("textbox", { name: "Student 2, Quiz" }).fill("90");
  await page.keyboard.press("Enter");

  // The column's new name says that the page read after the first grade is the one on screen.
  await asSchool(schoolId, (db) => db.update(tables.markColumns).set({ title: "Oral" }));
  reading.resolve(null);

  const second = page.getByRole("textbox", { name: "Student 2, Oral" });

  await expect(second).toHaveValue("90");

  saving.resolve(null);

  await expect.poll(() => countMarks(schoolId)).toBe(2);
  await expect(second).toHaveValue("90");
});

test("closing grades and looking at the sharing time both keep results private", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, students: 1 });

  // The first of the fixture's three terms has already ended.
  await page.goto(`/classes/${classId}/reports?term=1`);
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Close without grades" }).click();

  await expect(dialog.getByText(/There are no grades/u)).toBeVisible();

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("link", { name: "Enter grades" }).click();
  await addColumn(page, "Quiz");

  const first = page.getByRole("textbox", { name: "Student 1, Quiz" });

  // The keyboard waits on the first student.
  await expect(first).toBeFocused();

  // Something to grade with no grade in it makes no report card ready.
  await page.getByRole("link", { name: "Report cards" }).click();
  await page.getByRole("link", { name: "Enter grades" }).click();
  await first.fill("83");
  await page.keyboard.press("Enter");

  await expect.poll(() => countMarks(schoolId)).toBe(1);

  await page.getByRole("link", { name: "Report cards" }).click();

  const close = /^Close the (?:semester|term)$/u;
  await page.getByRole("button", { name: close }).click();

  await expect(dialog.getByText(/Nothing is shared yet/u)).toBeVisible();

  await dialog.getByRole("button", { name: close }).click();

  const review = page.getByRole("button", { name: "Share results" });
  await review.click();

  await expect(dialog.getByText(/Students see it .+, families /u)).toBeVisible();

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.reload();

  await expect(review).toBeVisible();

  const result = await asSchool(schoolId, (client) =>
    client.query.termResults.findFirst({
      columns: { closedAt: true, familySeesAt: true, studentSeesAt: true },
      where: { termKey: "1" },
    }),
  );

  expect(result).toEqual({ closedAt: expect.any(Date), familySeesAt: null, studentSeesAt: null });
});
