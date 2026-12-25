import { db, eq, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { type Page, expect, test } from "./fixtures";
import { openAs, waitForLessonStart } from "./study-flow";

/** A learner whose plan has two one-screen lessons in one chapter, the first already finished. */
async function createLearner() {
  const suffix = uniqueTag(6);

  const [user, chapter, first, second] = await Promise.all([
    createE2EUser(getBaseURL()),
    libraryChapterFixture({ title: `Inside the atom ${suffix}` }),
    playableLessonFixture({
      lesson: { title: `An almost empty atom ${suffix}` },
      steps: ["explanation"],
    }),
    playableLessonFixture({
      lesson: { title: `Why it doesn't fall ${suffix}` },
      steps: ["explanation"],
    }),
  ]);

  const goal = await goalFixture({ timezone: "UTC", userId: user.id });
  const lessons = [first.lesson, second.lesson];

  await Promise.all([
    planFixture({
      goalId: goal.id,
      items: lessons.map((lesson, index) => ({
        chapterId: chapter.id,
        lessonId: lesson.id,
        status: index === 0 ? "done" : "todo",
      })),
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    learningEventFixture({
      contentIds: { lessonId: first.lesson.id },
      endedAt: new Date(),
      goalId: goal.id,
      lessonKind: "library",
      userId: user.id,
    }),
    ...lessons.flatMap((lesson, position) => [
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      db
        .update(tables.lessons)
        .set({ homeChapterId: chapter.id })
        .where(eq(tables.lessons.id, lesson.id))
        .returning()
        .then(foundRow),
    ]),
  ]);

  return { chapter, finished: first.lesson, goal, unfinished: second.lesson, user };
}

function savedCount(userId: string) {
  return db.$count(tables.savedLessons, eq(tables.savedLessons.userId, userId));
}

function sidebarRow(page: Page) {
  return page
    .getByRole("complementary", { name: "Sidebar" })
    .getByRole("link", { name: "Your lessons" });
}

test.describe("Saved lessons", () => {
  test("a lesson saved from the player's header stays saved to its end, and Your lessons lists it as saved", async ({
    browser,
  }) => {
    const { unfinished, user } = await createLearner();
    const page = await openAs(browser, user);
    await page.setViewportSize({ height: 900, width: 1440 });

    try {
      await page.goto("/today");
      await expectHydrated(page.getByRole("link", { name: "Mistakes notebook" }));

      const started = waitForLessonStart(page, unfinished.id);
      await page.goto(`/learn/${unfinished.id}`);

      const save = page.getByRole("button", { exact: true, name: "Save" });

      await expect(save).toHaveAttribute("aria-pressed", "false");

      await save.click();

      const saved = page.getByRole("button", { exact: true, name: "Saved" });

      await expect(saved).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => savedCount(user.id)).toBe(1);

      await page.getByRole("button", { name: /^Continue/u }).click();
      await started;

      await expect(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
      await expect(saved).toHaveCount(0);
      await expect.poll(() => savedCount(user.id)).toBe(1);

      await page.getByRole("link", { name: "Leave" }).click();

      await expect(page).not.toHaveURL(/\/learn\//u);

      await sidebarRow(page).click();

      await expect(page.getByRole("heading", { level: 1, name: "Your lessons" })).toBeVisible();

      await page
        .getByRole("navigation", { name: "Your lessons" })
        .getByRole("link", { name: /^Saved/u })
        .click();

      const savedList = page.getByRole("list", { name: "Saved lessons" });

      await expect(savedList.getByRole("link", { name: unfinished.title })).toBeVisible();

      await page.goto("/saved-lessons");

      await expect(page).toHaveURL(/\/lessons\?tab=saved$/u);
      await expect(savedList.getByRole("link", { name: unfinished.title })).toBeVisible();
    } finally {
      await page.context().close();
    }
  });
});
