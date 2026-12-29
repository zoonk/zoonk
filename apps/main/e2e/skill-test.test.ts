import { db, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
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
import { type Page, expect, test } from "./fixtures";
import { openAs } from "./study-flow";

const BANK = 48;

/** A choice for every two tasks. The rest of these stand in for tasks nobody could write. */
const CHOICES = 16;
const QUESTIONS = 24;

/** A course's level with its questions written, and somebody who never studied it. */
async function createTestTaker() {
  const [user, org] = await Promise.all([createE2EUser(getBaseURL()), aiOrganizationFixture()]);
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

/** Everything but the last question, answered elsewhere since this page opened. */
async function answerUntilLast({ isCorrect, userId }: { isCorrect: boolean; userId: string }) {
  const sitting = foundRow(await db.query.skillTests.findFirst({ where: { userId } }));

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
});
