import { type GoalKind, and, countRows, found, prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { getChapterMindMap } from "./get-chapter-mind-map";
import { requestChapterMindMapFor } from "./request-chapter-mind-map";

const TIME_ZONE = "UTC";

async function chapterOfTwoLessons() {
  const [chapter, first, last, skill] = await Promise.all([
    libraryChapterFixture({ title: "Cells" }),
    libraryLessonFixture({ contentStatus: "completed", title: "What a cell is" }),
    playableLessonFixture({ steps: ["explanation", "summary"] }),
    skillFixture(),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: first.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: last.lesson.id, position: 1 }),
    lessonSkillFixture({ lessonId: last.lesson.id, skillId: skill.id }),
  ]);

  return { chapter, first, last: last.lesson };
}

type Chapter = Awaited<ReturnType<typeof chapterOfTwoLessons>>;

/**
 * A learner who studied the chapter's first lesson and has its last one left. Today is saved, so
 * starting a lesson doesn't plan the goal again from inputs this fixture doesn't have.
 */
async function learnerOf({ chapter, first, last }: Chapter, kind: GoalKind = "learn") {
  const user = await userFixture();
  const goal = await goalFixture({ kind, timezone: TIME_ZONE, userId: user.id });

  const [plan] = await Promise.all([
    planFixture({ goalId: goal.id }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
  ]);

  await Promise.all([
    planItemFixture({
      chapterId: chapter.id,
      lessonId: first.id,
      planId: plan.id,
      position: 0,
      status: "done",
    }),
    planItemFixture({ chapterId: chapter.id, lessonId: last.id, planId: plan.id, position: 1 }),
  ]);

  mockSession(user.id);
  return { goal, user };
}

async function startRun({ lessonId }: { lessonId: string }) {
  const started = await startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId });

  if (started.status !== "started") {
    throw new Error(`Expected a started run, got ${started.status}`);
  }

  return started.run.runId;
}

async function finishRun({ lessonId, runId }: { lessonId: string; runId: string }) {
  const outcome = await completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId });

  if (outcome.status !== "completed") {
    throw new Error(`Expected a completion, got ${outcome.status}`);
  }

  return outcome.completion;
}

function owedMaps(userId: string) {
  return prisma.orm.public.FollowUp.where({ kind: "makeChapterMindMap", userId })
    .select("input", "key")
    .all();
}

describe("a finished chapter", () => {
  it("reports the lesson that finished it and owes its map once, without claiming the map", async () => {
    const chapter = await chapterOfTwoLessons();
    const { goal, user } = await learnerOf(chapter);
    const lessonId = chapter.last.id;
    const runId = await startRun({ lessonId });

    const finishedChapter = { chapterId: chapter.chapter.id, goalId: goal.id, title: "Cells" };

    await expect(finishRun({ lessonId, runId })).resolves.toMatchObject({
      finishedChapter,
      studyBlock: null,
    });

    await expect(finishRun({ lessonId, runId })).resolves.toMatchObject({ finishedChapter });

    await expect(owedMaps(user.id)).resolves.toStrictEqual([
      { input: { chapterId: chapter.chapter.id, goalId: goal.id }, key: chapter.chapter.id },
    ]);

    await expect(
      countRows(prisma.orm.public.ChapterMindMap.where({ chapterId: chapter.chapter.id })),
    ).resolves.toBe(0);

    await expect(
      countRows(prisma.orm.public.UsageRecord.where({ kind: "mindMap", userId: user.id })),
    ).resolves.toBe(0);

    await expect(getChapterMindMap({ chapterId: chapter.chapter.id })).resolves.toMatchObject({
      mindMap: { lessonsToWrite: 0, status: "drawing" },
    });

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({ finishedChapter: null, isFirstCompletion: false });
  });

  it.each(["quiet", "ended"])(
    "checks a %s drawing when a finish asks for the chapter map",
    async (state) => {
      const chapter = await chapterOfTwoLessons();
      const { goal, user } = await learnerOf(chapter);
      const chapterId = chapter.chapter.id;
      const lessonId = chapter.last.id;
      const live = state === "quiet";
      vi.stubGlobal("zoonkMapRunReader", async () => (live ? state : null));

      await prisma.orm.public.ChapterMindMap.create({
        chapterId,
        language: "en",
        runId: state,
        status: "running",
        updatedAt: live ? new Date(Date.now() - 11 * 60_000) : new Date(),
      });

      await finishRun({ lessonId, runId: await startRun({ lessonId }) });

      await expect(owedMaps(user.id)).resolves.toStrictEqual([
        { input: { chapterId, goalId: goal.id }, key: chapterId },
      ]);

      await expect(
        requestChapterMindMapFor({ chapterId, goalId: goal.id, userId: user.id }),
      ).resolves.toStrictEqual({ generationId: live ? state : null, status: "drawing" });

      await expect(
        countRows(prisma.orm.public.UsageRecord.where({ kind: "mindMap", userId: user.id })),
      ).resolves.toBe(live ? 0 : 1);

      await expect(
        countRows(prisma.orm.public.FollowUp.where({ key: `${chapterId}:launch` })),
      ).resolves.toBe(live ? 0 : 1);
    },
  );

  it("reports a chapter the plan files its lessons under by their home, as the list shows it", async () => {
    const chapter = await chapterOfTwoLessons();
    const { goal, user } = await learnerOf(chapter);
    const lessonId = chapter.last.id;

    await Promise.all([
      prisma.orm.public.Lesson.where((row) =>
        row.id.in([chapter.first.id, lessonId]),
      ).updateAndCount({ homeChapterId: chapter.chapter.id }),
      prisma.orm.public.PlanItem.where((row) =>
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ).updateAndCount({ chapterId: null }),
    ]);

    await expect(getChapterMindMap({ chapterId: chapter.chapter.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({
      finishedChapter: { chapterId: chapter.chapter.id, goalId: goal.id, title: "Cells" },
    });

    await expect(owedMaps(user.id)).resolves.toStrictEqual([
      { input: { chapterId: chapter.chapter.id, goalId: goal.id }, key: chapter.chapter.id },
    ]);
  });

  it("waits for a lesson filed under its home before the one the plan names the chapter for", async () => {
    const chapter = await chapterOfTwoLessons();
    const { goal, user } = await learnerOf(chapter);
    const skill = await skillFixture();

    await lessonSkillFixture({ lessonId: chapter.first.id, skillId: skill.id });

    await found(
      prisma.orm.public.Lesson.where({ id: chapter.first.id }).updateAll({
        homeChapterId: chapter.chapter.id,
      }),
    );

    await prisma.orm.public.PlanItem.where((row) =>
      and(
        row.lessonId.eq(chapter.first.id),
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ),
    ).updateAndCount({ chapterId: null, status: "todo" });

    const lessonId = chapter.last.id;

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({ finishedChapter: null });

    await expect(owedMaps(user.id)).resolves.toStrictEqual([]);
  });

  it("reports only a finish in the goal being studied, yet owes every finished chapter's map", async () => {
    const chapter = await chapterOfTwoLessons();
    const { goal: studied, user } = await learnerOf(chapter);
    const lessonId = chapter.last.id;

    await learningProfileFixture({ activeGoalId: studied.id, userId: user.id });
    await finishRun({ lessonId, runId: await startRun({ lessonId }) });

    const [other, later] = await Promise.all([
      goalFixture({ timezone: TIME_ZONE, userId: user.id }),
      goalFixture({ timezone: TIME_ZONE, userId: user.id }),
    ]);

    const [otherPlan, laterPlan] = await Promise.all([
      planFixture({ goalId: other.id }),
      planFixture({ goalId: later.id }),
      studySessionFixture({ goalId: later.id, userId: user.id }),
    ]);

    await planItemFixture({ chapterId: chapter.chapter.id, lessonId, planId: otherPlan.id });

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({ finishedChapter: null, isFirstCompletion: false });

    await expect(owedMaps(user.id)).resolves.toStrictEqual([
      { input: { chapterId: chapter.chapter.id, goalId: other.id }, key: chapter.chapter.id },
    ]);

    await Promise.all([
      planItemFixture({ chapterId: chapter.chapter.id, lessonId, planId: laterPlan.id }),
      found(
        prisma.orm.public.UserLearningProfile.where({ userId: user.id }).updateAll({
          activeGoalId: later.id,
        }),
      ),
    ]);

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({
      finishedChapter: { chapterId: chapter.chapter.id, goalId: later.id, title: "Cells" },
      isFirstCompletion: false,
    });
  });

  it("owes no map once the chapter has one, and none for a language's unit", async () => {
    const chapter = await chapterOfTwoLessons();
    const lessonId = chapter.last.id;

    await prisma.orm.public.ChapterMindMap.create({
      chapterId: chapter.chapter.id,
      language: "en",
      status: "completed",
    });

    const second = await learnerOf(chapter);

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({ finishedChapter: { goalId: second.goal.id } });

    await expect(owedMaps(second.user.id)).resolves.toStrictEqual([]);

    const language = await learnerOf(chapter, "language");

    await expect(
      finishRun({ lessonId, runId: await startRun({ lessonId }) }),
    ).resolves.toMatchObject({ finishedChapter: null });

    await expect(owedMaps(language.user.id)).resolves.toStrictEqual([]);
  });
});
