import { found, prisma } from "../../../packages/db/src/index.ts";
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

  await found(prisma.orm.public.Plan.where({ goalId: goal.id }).deleteAll());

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
  const entry = await prisma.orm.public.CourseChapter.where({
    courseId: goal.primaryCourseId ?? "",
    level: "overview",
  })
    .orderBy((row) => row.position.asc())
    .include("chapter")
    .firstOrThrow();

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
    prisma.orm.public.PlanItem.where({ planId: plan.id }).updateAndCount({
      completedAt: now,
      status: "done",
    }),
    learningProfileFixture({ activeGoalId: finished.id, userId }),
  ]);

  return "/today";
}
