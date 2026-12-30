import { db, eq, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type Browser, type Page, expect, test } from "./fixtures";
import { openAs } from "./study-flow";

const BANK = 48;

/** A choice for every two tasks. The rest of these stand in for tasks nobody could write. */
const CHOICES = 16;
const QUESTIONS = 24;

/** A course's level with its questions written, and somebody who never studied it. */
async function createTestTaker({ withSubscription = true } = {}) {
  const [user, org] = await Promise.all([
    createE2EUser(getBaseURL(), { withSubscription }),
    aiOrganizationFixture(),
  ]);

  const title = `Reading maps ${crypto.randomUUID()}`;

  const [course, chapter, skill] = await Promise.all([
    courseFixture({ isPublished: true, organizationId: org.id, title }),
    libraryChapterFixture({ title: "Map scales" }),
    skillFixture({ name: "Read a scale" }),
  ]);

  const lesson = await libraryLessonFixture({
    homeChapterId: chapter.id,
    title: "What a scale says",
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
    ...Array.from({ length: BANK }, (_, index) =>
      itemFixture({
        content: choiceItemContent(),
        field: `en:${course.id}:beginner${index < CHOICES ? "" : ":fallback"}`,
        heldFor: "test",
        skillId: skill.id,
      }),
    ),
  ]);

  return { lesson, start: `/skill-test?course=${course.id}&level=beginner`, title, user };
}

async function answerNext({ name, page, press }: { name: string; page: Page; press: string }) {
  await page.getByRole("radio", { exact: true, name }).click();
  await page.getByRole("button", { exact: true, name: press }).click();
}

function questionNumber(page: Page, number: number) {
  return page.getByRole("progressbar", { name: `Question ${number} of ${QUESTIONS}` });
}

async function startTest(page: Page, start: string) {
  await page.goto(start);
  await page.getByRole("button", { exact: true, name: "Start" }).click();

  await expect(questionNumber(page, 1)).toBeVisible();
}

async function findSitting(userId: string) {
  return foundRow(await db.query.skillTests.findFirst({ where: { userId } }));
}

/** Everything but the last question, answered elsewhere since this page opened. */
async function answerUntilLast({ isCorrect, userId }: { isCorrect: boolean; userId: string }) {
  const sitting = await findSitting(userId);

  const answered = await db.query.attempts.findMany({
    columns: { itemId: true },
    where: { focusTestId: sitting.id },
  });

  const done = new Set(answered.map(({ itemId }) => itemId));
  const now = new Date();

  await db.insert(tables.attempts).values(
    sitting.questions
      .slice(0, -1)
      .filter(({ id }) => !done.has(id))
      .map(({ id }) => ({
        answer: { selectedIndex: 0 },
        durationMs: 1000,
        focusTestId: sitting.id,
        fromLesson: false,
        hour: now.getUTCHours(),
        isCorrect,
        isPlacement: true,
        itemId: id,
        localDate: now,
        userId,
      })),
  );
}

/** Makes it a language's test on its text, with the questions before it done. */
async function skipToText(userId: string) {
  const sitting = await findSitting(userId);
  const first = foundRow(sitting.questions[0]);

  await Promise.all([
    db
      .update(tables.items)
      .set({ content: { ...choiceItemContent(), writingPrompt: "Write to a friend." } })
      .where(eq(tables.items.id, first.id)),
    db
      .update(tables.skillTests)
      .set({
        courseId: null,
        courseLevel: null,
        kind: "languageLevel",
        level: "A2",
        questions: [first],
        targetLanguage: "es",
      })
      .where(eq(tables.skillTests.id, sitting.id)),
    db
      .insert(tables.attempts)
      .values({
        answer: { selectedIndex: 0 },
        durationMs: 1000,
        focusTestId: sitting.id,
        fromLesson: false,
        hour: 0,
        isCorrect: true,
        isPlacement: true,
        itemId: first.id,
        localDate: new Date(),
        userId,
      }),
  ]);

  return sitting;
}

const LAST_SECONDS_MS = 8000;

/** Opens the sitting again with only its last seconds left. */
async function openLastSeconds(page: Page, { id }: { id: string }) {
  await db
    .update(tables.skillTests)
    .set({ dueAt: new Date(Date.now() + LAST_SECONDS_MS) })
    .where(eq(tables.skillTests.id, id));

  await page.reload();
}

/** The connection goes down before the time runs out. */
async function runOutOffline(page: Page) {
  await page.context().setOffline(true);

  await expect(page.getByRole("heading", { level: 1, name: "Time’s up" })).toBeVisible({
    timeout: LAST_SECONDS_MS * 2,
  });

  await expect(page.getByRole("alert").filter({ hasText: "Connection lost" })).toBeVisible();
  await expect(page.getByText("Your answers are saved.")).toBeHidden();
  await expect(page.getByRole("button", { name: "See result" })).toBeDisabled();
}

/** Somebody's last words, written with no connection as the time ran out. */
async function writeOffline(browser: Browser) {
  const { start, user } = await createTestTaker();
  const page = await openAs(browser, user);

  await startTest(page, start);
  const sitting = await skipToText(user.id);
  await openLastSeconds(page, sitting);
  const field = page.getByRole("textbox", { name: "Your answer" });

  await expectHydrated(field);

  await page.context().setOffline(true);
  await field.fill("Hola Ana, ven el sábado");
  await runOutOffline(page);

  return { page, sitting };
}

async function comeBackInTime(page: Page) {
  await page.context().setOffline(false);

  await expect(page.getByText("Your answers are saved.")).toBeVisible();
}

test.describe("A skill's test", () => {
  test("goes on where it was left, and a pass shows its check on the learner's page", async ({
    browser,
  }) => {
    const { start, title, user } = await createTestTaker();
    const page = await openAs(browser, user);

    await startTest(page, start);
    await answerNext({ name: "Right answer", page, press: "Next" });

    await expect(questionNumber(page, 2)).toBeVisible();

    await answerUntilLast({ isCorrect: true, userId: user.id });
    await page.goto(start);

    await expect(questionNumber(page, QUESTIONS)).toBeVisible();

    await answerNext({ name: "Right answer", page, press: "Finish" });

    await expect(page.getByRole("heading", { level: 1, name: "You passed" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Show on my page" }).click();

    await expect(page).toHaveURL(/\/skills$/u);
    await expect(page.getByRole("link", { name: title })).toContainText(/Beginner.*Tested/u);

    await expect(
      db.query.profileSkills.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ isShown: true, showsTest: true });
  });

  test("asks a free learner to subscribe once they press Start", async ({ browser }) => {
    const { start, title, user } = await createTestTaker({ withSubscription: false });
    const page = await openAs(browser, user);

    await page.goto(start);

    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page.getByText("This test needs a subscription")).toBeVisible();
    await expect(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeHidden();

    await expect(
      db.query.skillTests.findFirst({ where: { userId: user.id } }),
    ).resolves.toBeUndefined();
  });

  test("names what's left to learn after a fail, and opens again only on its day", async ({
    browser,
  }) => {
    const { lesson, start, user } = await createTestTaker();
    const page = await openAs(browser, user);

    await startTest(page, start);
    await answerUntilLast({ isCorrect: false, userId: user.id });
    await page.reload();
    await answerNext({ name: "Wrong answer", page, press: "Finish" });

    await expect(page.getByRole("heading", { level: 1, name: "1 topic to go" })).toBeVisible();

    await expect(page.getByRole("link", { name: /^Read a scale/u })).toHaveAttribute(
      "href",
      `/learn/${lesson.id}`,
    );

    await page.goto(start);

    await expect(page.getByText("Your next try")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeHidden();
  });

  test("counts an answer picked as the time ran out with no connection", async ({ browser }) => {
    const { start, user } = await createTestTaker();
    const page = await openAs(browser, user);

    await startTest(page, start);
    await answerUntilLast({ isCorrect: true, userId: user.id });
    await openLastSeconds(page, await findSitting(user.id));
    const answer = page.getByRole("radio", { exact: true, name: "Right answer" });

    await expectHydrated(answer);

    await answer.click();
    await runOutOffline(page);
    await comeBackInTime(page);
    await page.getByRole("button", { name: "See result" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "You passed" })).toBeVisible();
    await expect(findSitting(user.id)).resolves.toMatchObject({ right: QUESTIONS });
  });

  test("keeps the last words written as the time ran out with no connection", async ({
    browser,
  }) => {
    const { page, sitting } = await writeOffline(browser);
    await comeBackInTime(page);

    await expect(
      db.query.attempts.findFirst({ where: { focusTestId: sitting.id, itemId: { isNull: true } } }),
    ).resolves.toMatchObject({
      answer: { isDone: true, kind: "writing", text: "Hola Ana, ven el sábado" },
    });
  });

  test("never says the last words were saved when they came back too late", async ({ browser }) => {
    const { page, sitting } = await writeOffline(browser);

    await db
      .update(tables.skillTests)
      .set({ dueAt: new Date(Date.now() - MS_PER_MINUTE) })
      .where(eq(tables.skillTests.id, sitting.id));

    await page.context().setOffline(false);
    const lost = page.getByText("Your last changes weren’t saved.");

    await expect(lost).toBeVisible();
    await expect(page.getByText("Your answers are saved.")).toBeHidden();

    // Opened again, it knows no better.
    await page.reload();

    await expect(lost).toBeVisible();
    await expect(page.getByText("Your answers are saved.")).toBeHidden();
  });
});
