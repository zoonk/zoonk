import "server-only";
import { type CourseLevel, and, found, prisma, related } from "@zoonk/db";

export type EarlyOutlineChapter = { chapterId: string; goalIds: string[]; position: number };

/** Internal: the calling workflow must hold the course's outline claim. */
export async function findEarlyOutlineChapter({
  courseId,
  level,
  nextPosition,
}: {
  courseId: string;
  level: CourseLevel;
  nextPosition: number;
}): Promise<EarlyOutlineChapter | null> {
  const placement = await prisma.orm.public.CourseChapter.where((row) =>
    and(row.courseId.eq(courseId), row.level.eq(level), row.position.gte(nextPosition)),
  )
    .select("chapterId", "position")
    .include("chapter", (chapter) => chapter.select("outlineStatus"))
    .first();

  if (!placement) {
    return null;
  }

  if (related(placement.chapter).outlineStatus !== "completed") {
    await found(
      prisma.orm.public.CourseChapter.where({
        chapterId: placement.chapterId,
        courseId,
      }).deleteAll(),
    );

    return null;
  }

  const goals = await prisma.orm.public.Goal.where((row) =>
    and(
      row.plan.some((plan) =>
        plan.items.some((item) =>
          item.lesson.some((lesson) =>
            lesson.chapters.some((chapter) => chapter.chapterId.eq(placement.chapterId)),
          ),
        ),
      ),
      row.status.eq("active"),
    ),
  )
    .select("id")
    .all();

  return {
    chapterId: placement.chapterId,
    goalIds: goals.map((goal) => goal.id),
    position: placement.position,
  };
}

/** Internal: the run id must come from the workflow that saved the outline. */
export async function relabelOutlineRun({
  model,
  runId,
}: {
  model: string;
  runId: string;
}): Promise<void> {
  await prisma.transaction(async (tx) => {
    await tx.orm.public.Chapter.where({ runId }).updateAndCount({ model });
    await tx.orm.public.Lesson.where({ runId }).updateAndCount({ model });
    await tx.orm.public.Skill.where({ runId }).updateAndCount({ model });
  });
}
