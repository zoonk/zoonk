import "server-only";
import { type CourseLevel, db, eq, foundRow, matching, tables } from "@zoonk/db";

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
  const placement = await db.query.courseChapters.findFirst({
    columns: { chapterId: true, position: true },
    where: { courseId, level, position: { gte: nextPosition } },
    with: { chapter: { columns: { outlineStatus: true } } },
  });

  if (!placement) {
    return null;
  }

  if (placement.chapter.outlineStatus !== "completed") {
    foundRow(
      await db
        .delete(tables.courseChapters)
        .where(matching.courseChapters({ chapterId: placement.chapterId, courseId }))
        .returning({ courseId: tables.courseChapters.courseId }),
    );

    return null;
  }

  const goals = await db.query.goals.findMany({
    columns: { id: true },
    where: {
      plan: { items: { lesson: { chapters: { chapterId: placement.chapterId } } } },
      status: "active",
    },
  });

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
  await db.transaction(async (tx) => {
    await tx.update(tables.chapters).set({ model }).where(eq(tables.chapters.runId, runId));
    await tx.update(tables.lessons).set({ model }).where(eq(tables.lessons.runId, runId));
    await tx.update(tables.skills).set({ model }).where(eq(tables.skills.runId, runId));
  });
}
