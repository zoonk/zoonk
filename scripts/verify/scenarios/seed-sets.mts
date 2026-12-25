import { db, eq, foundRow, tables } from "../../../packages/db/src/index.ts";
import { goalFixture, planFixture } from "../../../packages/testing/src/fixtures/goals.ts";
import { learningProfileFixture } from "../../../packages/testing/src/fixtures/learning-profiles.ts";
import { libraryChapterFixture } from "../../../packages/testing/src/fixtures/library-chapters.ts";
import { playableLessonFixture } from "../../../packages/testing/src/fixtures/playable-lessons.ts";
import { type SeedContext } from "./seed.mts";
import { FIRST_SET } from "./study-sets.mts";

export async function seedFirstSet({ goal, state }: SeedContext) {
  const failed = state === "failed-lesson";

  const [chapter, following] = await Promise.all([
    libraryChapterFixture({ title: FIRST_SET.title }),
    libraryChapterFixture({ title: "How atoms bond" }),
  ]);

  const lessons = await Promise.all(
    [...FIRST_SET.lessons, following.title].map(async (title, index) => {
      const { lesson } = await playableLessonFixture({
        lesson: {
          contentStatus: failed && index === 0 ? "failed" : "completed",
          estimatedMinutes: 3,
          homeChapterId: index < FIRST_SET.lessons.length ? chapter.id : following.id,
          title,
        },
        steps: ["explanation"],
      });

      return lesson;
    }),
  );

  await db
    .delete(tables.plans)
    .where(eq(tables.plans.goalId, goal.id))
    .returning({ id: tables.plans.id })
    .then(foundRow);

  const items = lessons.map((lesson) => ({
    chapterId: lesson.homeChapterId,
    lessonId: lesson.id,
    minutes: lesson.estimatedMinutes,
    titleSnapshot: lesson.title,
  }));

  // Its practice is skipped already, so the last lesson ends the block.
  const practice = {
    facts: { firstLessonKey: `lesson:${lessons[0]?.id}` },
    kind: "practice" as const,
    status: "skipped" as const,
    titleSnapshot: "",
  };

  await planFixture({
    goalId: goal.id,
    items: [
      ...items.slice(0, FIRST_SET.lessons.length),
      practice,
      ...items.slice(FIRST_SET.lessons.length),
    ],
  });

  return failed ? "/session" : "/today";
}

export async function seedFinishedGoal({ goal, now, userId }: SeedContext) {
  const entry = foundRow(
    await db.query.courseChapters.findFirst({
      orderBy: { position: "asc" },
      where: { courseId: goal.primaryCourseId ?? "", level: "overview" },
      with: { chapter: true },
    }),
  );

  const finished = await goalFixture({
    primaryCourseId: entry.courseId,
    title: goal.title,
    userId,
  });

  const plan = await planFixture({
    goalId: finished.id,
    items: [{ chapterId: entry.chapterId, kind: "chapter", titleSnapshot: entry.chapter.title }],
  });

  await Promise.all([
    db
      .update(tables.planItems)
      .set({ completedAt: now, status: "done" })
      .where(eq(tables.planItems.planId, plan.id)),
    learningProfileFixture({ activeGoalId: finished.id, userId }),
  ]);

  return "/today";
}
