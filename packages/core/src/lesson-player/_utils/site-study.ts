import "server-only";
import { prisma } from "@zoonk/db";
import { type RunsOf, findCountedGoals, lessonRunsWhere } from "./lesson-runs";

/**
 * On a company's site, when they first opened the lesson with it: an answer from before was given
 * elsewhere. Undefined everywhere else, where every answer counts.
 */
export async function findFirstOpening({
  lessonId,
  ...learner
}: RunsOf & { lessonId: string }): Promise<Date | undefined> {
  const goalIds = await findCountedGoals(prisma, learner);

  const first =
    goalIds &&
    (await prisma.orm.public.LearningEvent.where(
      lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
    )
      .orderBy((row) => row.startedAt.asc())
      .select("startedAt")
      .first());

  return first?.startedAt;
}

/** What the runs in these goals earned, on one of the learner's days or in all. */
export async function sumBrainPower({
  goalIds,
  localDate,
  userId,
}: {
  goalIds: readonly string[];
  localDate?: Date;
  userId: string;
}): Promise<number> {
  const earned = await prisma.orm.public.LearningEvent.where({ userId })
    .where((run) => run.goalId.in([...goalIds]))
    .with((runs) => localDate && runs.where({ localDate }))
    .aggregate((aggregate) => ({ brainPower: aggregate.sum("brainPower") }));

  return earned.brainPower ?? 0;
}
