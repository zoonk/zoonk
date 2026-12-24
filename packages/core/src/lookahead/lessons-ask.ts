import "server-only";
import { type TransactionClient, and, countRows, prisma } from "@zoonk/db";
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
  await prisma.orm.public.Plan.where({ goalId, lessonsAskedAt: new Date(askedAt) }).updateAndCount({
    lessonsAskedAt: null,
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
  const outstanding = await countRows(
    prisma.orm.public.Course.where((row) =>
      and(row.id.in([...startedCourseIds]), row.outlineStatus.notIn(["completed", "failed"])),
    ),
  );

  if (outstanding === 0) {
    await clearLessonsAsk({ askedAt, goalId });
  }
}
