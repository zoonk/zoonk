import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { openAs } from "./study-day";

/** A one-pixel picture, so the map has a thumbnail without a file to serve. */
const PICTURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HJ4BAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const STRUCTURE = {
  branches: ["Nucleus", "Electron", "Empty space"].map((title) => ({
    drawing: title,
    explanation: `What ${title} means`,
    points: [title],
    title,
  })),
  centralIdea: "An atom is mostly empty",
  comparison: null,
  summary: "A tiny nucleus with electrons around it",
  title: "Inside the atom",
};

/** Today's session: one map review, already open, over a chapter whose map is drawn. */
async function createMapReview() {
  const suffix = randomUUID().slice(0, 6);

  const [user, chapter, skill, { lesson }] = await Promise.all([
    createE2EUser(getBaseURL()),
    libraryChapterFixture({ title: `Inside the atom ${suffix}` }),
    skillFixture({ name: `Atoms ${suffix}` }),
    playableLessonFixture({ lesson: { title: "An almost empty atom" }, steps: ["explanation"] }),
  ]);

  const goal = await goalFixture({
    timezone: "UTC",
    title: `Understand atoms ${suffix}`,
    userId: user.id,
  });

  const [session] = await Promise.all([
    studySessionFixture({ goalId: goal.id, plannedMinutes: 5, status: "active", userId: user.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    prisma.lesson.update({ data: { homeChapterId: chapter.id }, where: { id: lesson.id } }),
    planFixture({
      goalId: goal.id,
      items: [{ chapterId: chapter.id, lessonId: lesson.id, skillId: skill.id }],
    }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    prisma.chapterMindMap.create({
      data: {
        chapterId: chapter.id,
        imageHeight: 1,
        imageUrl: PICTURE,
        imageWidth: 1,
        language: "en",
        status: "completed",
        structure: STRUCTURE,
        thumbnailUrl: PICTURE,
      },
    }),
  ]);

  const startedAt = new Date();

  await studySessionBlockFixture({
    estimatedMinutes: 1,
    kind: "review",
    payload: {
      maps: [{ chapterId: chapter.id, lessonId: null }],
      timing: { activeAt: startedAt.toISOString(), elapsedMs: 0 },
    },
    position: 0,
    sessionId: session.id,
    startedAt,
    status: "active",
  });

  return { user };
}

test.describe("Map review", () => {
  test("leaving while its finish saves takes the learner where they went at once", async ({
    browser,
  }) => {
    const { user } = await createMapReview();
    const page = await openAs(browser, user);
    await page.goto("/session");

    await page.getByRole("button", { name: "Screen options" }).click();

    await expect(page.getByRole("menuitem", { name: "Finish review" })).toBeVisible();

    await holdActionAnswer(page, "/session**", {
      start: () => page.getByRole("menuitem", { name: "Finish review" }).click(),
      whileHeld: async () => {
        await page.getByRole("link", { name: "Leave" }).click();

        await expect(page).toHaveURL(/\/today$/u);
      },
    });

    await expect(page).toHaveURL(/\/today$/u);
    await expect(page.getByRole("heading", { name: "Review complete" })).toHaveCount(0);

    await page.context().close();
  });
});
