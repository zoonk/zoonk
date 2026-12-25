import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { oweLessonFigures } from "../lesson-questions/figures/claim-figures";
import { markLessonsAsked } from "../lookahead/_utils/lessons-asked";
import { type FollowUp } from "./follow-up-contract";
import { getFirstLessonWrite } from "./owe-asked-lessons";
import { oweFollowUps, recordFollowUps } from "./owe-follow-ups";

/**
 * A plan write can bring in topics whose lessons nobody started writing: the day reads as getting
 * them from now on, and the preparation that ends the ask runs after the response. `also` is other
 * work the same write owes. Pass the write's transaction when it has one, so a request that fails
 * after the write still owes the work.
 */
export async function oweGoalLessons({
  also = [],
  db: client,
  goalId,
  requirePlan = false,
  userId,
}: {
  also?: readonly FollowUp[];
  db?: TransactionClient;
  goalId: string;
  requirePlan?: boolean;
  userId: string;
}): Promise<void> {
  if (!client) {
    await db.transaction((tx) => oweGoalLessons({ also, db: tx, goalId, requirePlan, userId }));

    return;
  }

  const lessonsAskedAt = await markLessonsAsked(client, { goalId, now: new Date() });

  if (requirePlan && lessonsAskedAt === null) {
    return;
  }

  await oweLessonFigures({ goalId, tx: client, userId });

  await oweFollowUps({
    db: client,
    followUps: [{ input: { goalId, lessonsAskedAt }, kind: "prepareGoalLessons" }, ...also],
    userId,
  });
}

/** For a write that moved where the plan starts, such as a placement; pass its transaction when it has one. */
export async function owePlanStartLessons({
  db: client,
  goalId,
  userId,
}: {
  db?: TransactionClient;
  goalId: string;
  userId: string;
}): Promise<void> {
  if (!client) {
    await db.transaction((tx) => owePlanStartLessons({ db: tx, goalId, userId }));
    return;
  }

  await oweGoalLessons({
    also: await getFirstLessonWrite({ db: client, goalId }),
    db: client,
    goalId,
    userId,
  });
}

/**
 * A block's end asks for the lessons after it. Lesson 1 ends no block when it's played before the
 * plan exists or on its own, so its goal's next lessons are asked for here, or the first block would
 * wait for Today to ask. Without `lessonId`, every active goal of these plans.
 */
export async function oweOpeningLessons(
  client: TransactionClient,
  { lessonId, planIds }: { lessonId?: string; planIds: readonly string[] },
): Promise<void> {
  if (planIds.length === 0) {
    return;
  }

  const goals = await client.query.goals.findMany({
    columns: { id: true, userId: true },
    where: {
      kind: { ne: "explain" },
      ...(lessonId && { openingLessonId: lessonId }),
      plan: { id: { in: [...planIds] } },
      status: "active",
    },
  });

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- Each goal's ask is written in turn on the transaction's one connection.
    await oweGoalLessons({ db: client, goalId: goal.id, userId: goal.userId });
  }
}

/**
 * A guest is written lesson 1 only, so the account they make to keep going asks for the next
 * lessons of the goals they brought, in the link's transaction. Returns whether it owes work, for
 * the link to start once it commits.
 */
export async function recordPlannedGoalLessons(
  client: TransactionClient,
  { goalIds, userId }: { goalIds: readonly string[]; userId: string },
): Promise<boolean> {
  const goals = await client.query.goals.findMany({
    columns: { id: true },
    where: { id: { in: [...goalIds] }, kind: { ne: "explain" }, status: "active", userId },
  });

  const followUps: FollowUp[] = [];

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- Each goal's ask is written in turn on the transaction's one connection.
    const lessonsAskedAt = await markLessonsAsked(client, { goalId: goal.id, now: new Date() });

    if (lessonsAskedAt !== null) {
      followUps.push({ input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" });
    }
  }

  await recordFollowUps({ db: client, followUps, userId });
  return followUps.length > 0;
}
