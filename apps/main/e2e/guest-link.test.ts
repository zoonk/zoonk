import { type Page } from "@playwright/test";
import { db, foundRow } from "@zoonk/db";
import { getAiOrganization } from "@zoonk/e2e/fixtures/orgs";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseBandsFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { startCourseWithLevel } from "./course-start";
import { expect, test } from "./fixtures";
import { pressThrough, storyOnward } from "./study-flow";

async function createPublicLesson() {
  const id = uniqueTag();
  const org = await getAiOrganization();

  const course = await courseFixture({
    isPublished: true,
    language: "en",
    organizationId: org.id,
    slug: `e2e-guest-quantum-${id}`,
    title: `Quantum physics ${id}`,
  });

  const [chapter, skill] = await Promise.all([
    libraryChapterFixture({
      homeCourseId: course.id,
      slug: `atom-${id}`,
      title: `Inside the atom ${id}`,
    }),
    skillFixture({ name: `Explain why atoms are stable ${id}` }),
  ]);

  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    estimatedMinutes: 5,
    homeChapterId: chapter.id,
    slug: `electron-${id}`,
    title: `Why doesn't the electron fall in ${id}`,
  });

  await Promise.all([
    courseBandsFixture({ courseId: course.id, levels: ["intermediate", "advanced"] }),
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    libraryStepFixture({
      content: {
        options: [
          { id: "planet", isCorrect: false, text: "Yes, like a tiny planet" },
          { id: "cloud", isCorrect: true, text: "No, it's more like a cloud" },
        ],
        question: "Does the electron circle the nucleus like Earth circles the Sun?",
        reveal: "It spreads out into a cloud of places where it could be.",
        variant: "guess",
      },
      kind: "hook",
      lessonId: lesson.id,
      position: 0,
    }),
    libraryStepFixture({
      content: {
        basis: null,
        options: [
          { id: "a", isCorrect: true, reason: "Right.", text: "A cloud" },
          { id: "b", isCorrect: false, reason: "A planet would spiral in.", text: "A planet" },
        ],
        question: "Which picture fits?",
      },
      kind: "check",
      lessonId: lesson.id,
      position: 1,
    }),
  ]);

  return {
    course,
    lessonPath: `/b/${org.slug}/c/${course.slug}/ch/${chapter.slug}/l/${lesson.slug}`,
  };
}

async function finishAsGuest({ lessonPath, page }: { lessonPath: string; page: Page }) {
  await page.goto(lessonPath);
  await page.getByRole("button", { name: "No, it's more like a cloud" }).click();

  await expect(page).toHaveURL(/\/learn\/[0-9a-f-]{36}/u);

  await expect(
    page.getByText("It spreads out into a cloud of places where it could be."),
  ).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();

  await page.getByRole("radio", { name: "A cloud" }).click();
  await page.getByRole("button", { name: /^Check/u }).click();

  await expect(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();

  await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

  await expect(page.getByText("Brain Power")).toBeVisible();
}

function findGuest(courseId: string) {
  return db.query.attempts
    .findFirst({
      columns: {},
      where: { step: { lesson: { homeChapter: { homeCourseId: courseId } } } },
      with: { user: { columns: { id: true, isAnonymous: true } } },
    })
    .then(foundRow);
}

test.describe("A visitor from a public lesson page", () => {
  test("finishes the lesson as a guest and plans its course", async ({ page }) => {
    const { course, lessonPath } = await createPublicLesson();

    await finishAsGuest({ lessonPath, page });

    const guest = await findGuest(course.id);

    expect(guest.user.isAnonymous).toBe(true);

    const build = page.getByRole("button", { name: "Build my plan" });

    await pressThrough(page, () => storyOnward(page).click({ timeout: 1000 }), build);

    await build.click();

    await expect(page).toHaveURL(new RegExp(`/start/course/${course.id}$`, "u"));

    await startCourseWithLevel(page);

    await expect(page).toHaveURL(/\/start\/[0-9a-f-]{36}$/u);

    const goalId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

    await expect(
      db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    ).resolves.toMatchObject({
      details: { courseStart: { chapterId: null }, level: "basic" },
      primaryCourseId: course.id,
      userId: guest.user.id,
    });
  });

  test("signs up from the reminder's offer with the time they picked saved for the account", async ({
    page,
  }) => {
    const { course, lessonPath } = await createPublicLesson();
    await finishAsGuest({ lessonPath, page });

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Same time tomorrow?" })).toBeVisible();

    await page.getByRole("combobox", { name: /^Daily email reminder/u }).selectOption("06:45");
    await page.getByRole("button", { name: "Create a free account" }).click();

    await expect(page).toHaveURL(/\/auth\/en\/login/u);
    expect(decodeURIComponent(decodeURIComponent(page.url()))).toMatch(/next=\/today/u);

    const guest = await findGuest(course.id);

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: guest.user.id } }),
    ).resolves.toMatchObject({ emailOn: true, time: "06:45" });
  });
});
