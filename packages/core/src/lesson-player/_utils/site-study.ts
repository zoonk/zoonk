import "server-only";
import { db, matching, sum, tables } from "@zoonk/db";
import { type RunsOf, findCountedGoals, lessonRunsWhere } from "./lesson-runs";

/**
 * On a company's site, when they first opened the lesson with it: an answer from before was given
 * elsewhere. Undefined everywhere else, where every answer counts.
 */
export async function findFirstOpening({
  lessonId,
  ...learner
}: RunsOf & { lessonId: string }): Promise<Date | undefined> {
  const goalIds = await findCountedGoals(db, learner);

  const first =
    goalIds &&
    (await db.query.learningEvents.findFirst({
      columns: { startedAt: true },
      orderBy: { startedAt: "asc" },
      where: lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
    }));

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
  const [earned] = await db
    .select({ brainPower: sum(tables.learningEvents.brainPower).mapWith(Number) })
    .from(tables.learningEvents)
    .where(
      matching.learningEvents({
        goalId: { in: [...goalIds] },
        ...(localDate && { localDate: { eq: localDate } }),
        userId,
      }),
    );

  return earned?.brainPower ?? 0;
}
