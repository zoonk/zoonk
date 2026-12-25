import "server-only";
import { prisma } from "@zoonk/db";

export async function endLessonsAsk({
  askedAt,
  goalId,
  startedCourseIds,
}: {
  askedAt: number;
  goalId: string;
  startedCourseIds: readonly string[];
}): Promise<void> {
  const outstanding = await prisma.course.count({
    where: { id: { in: [...startedCourseIds] }, outlineStatus: { notIn: ["completed", "failed"] } },
  });

  if (outstanding === 0) {
    await prisma.plan.updateMany({
      data: { lessonsAskedAt: null },
      where: { goalId, lessonsAskedAt: new Date(askedAt) },
    });
  }
}
