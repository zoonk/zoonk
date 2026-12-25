import "server-only";
import { db, matching, tables } from "@zoonk/db";

export async function endLessonsAsk({
  askedAt,
  goalId,
  startedCourseIds,
}: {
  askedAt: number;
  goalId: string;
  startedCourseIds: readonly string[];
}): Promise<void> {
  const outstanding = await db.$count(
    tables.courses,
    matching.courses({
      id: { in: [...startedCourseIds] },
      outlineStatus: { notIn: ["completed", "failed"] },
    }),
  );

  if (outstanding === 0) {
    await db
      .update(tables.plans)
      .set({ lessonsAskedAt: null })
      .where(matching.plans({ goalId, lessonsAskedAt: { eq: new Date(askedAt) } }));
  }
}
