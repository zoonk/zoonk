import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { markLessonsAsked } from "./_utils/lessons-asked";

/**
 * The learner asked for the goal's next lessons. Returns the ask for that preparation to
 * end, or null without a plan. Authorize the goal first.
 */
export async function askForLessons({
  db = prisma,
  goalId,
  now = new Date(),
}: {
  db?: TransactionClient;
  goalId: string;
  now?: Date;
}): Promise<number | null> {
  return markLessonsAsked(db, { goalId, now });
}

async function clearLessonsAsk({ askedAt, goalId }: { askedAt: number; goalId: string }) {
  await prisma.plan.updateMany({
    data: { lessonsAskedAt: null },
    where: { goalId, lessonsAskedAt: new Date(askedAt) },
  });
}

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
    await clearLessonsAsk({ askedAt, goalId });
  }
}
