import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { askForLessons } from "../lookahead/lessons-ask";
import { type FollowUp } from "./follow-up-contract";
import { getFirstLessonWrite } from "./owe-asked-lessons";
import { oweFollowUps } from "./owe-follow-ups";

/**
 * A plan write can bring in topics whose lessons nobody started writing: the day reads as getting
 * them from now on, and the preparation that ends the ask runs after the response. `also` is other
 * work the same write owes. Pass the write's transaction when it has one, so a request that fails
 * after the write still owes the work.
 */
export async function oweGoalLessons({
  also = [],
  db,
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
  if (!db) {
    await prisma.$transaction((tx) =>
      oweGoalLessons({ also, db: tx, goalId, requirePlan, userId }),
    );

    return;
  }

  const lessonsAskedAt = await askForLessons({ db, goalId });

  if (requirePlan && lessonsAskedAt === null) {
    return;
  }

  await oweFollowUps({
    db,
    followUps: [{ input: { goalId, lessonsAskedAt }, kind: "prepareGoalLessons" }, ...also],
    userId,
  });
}

/** For a write that moved where the plan starts, such as a placement; pass its transaction when it has one. */
export async function owePlanStartLessons({
  db,
  goalId,
  userId,
}: {
  db?: TransactionClient;
  goalId: string;
  userId: string;
}): Promise<void> {
  if (!db) {
    await prisma.$transaction((tx) => owePlanStartLessons({ db: tx, goalId, userId }));
    return;
  }

  await oweGoalLessons({ also: await getFirstLessonWrite({ db, goalId }), db, goalId, userId });
}

/**
 * A set's finish asks for the lessons after it. A lesson of the plan done while an active goal has no set
 * yet, such as lesson 1 played before the plan existed, finishes none, so the goal's next lessons
 * are asked for here, or its first set would wait for a tap on Today.
 */
export async function oweFirstSetLessons(
  db: TransactionClient,
  { planIds }: { planIds: readonly string[] },
): Promise<void> {
  if (planIds.length === 0) {
    return;
  }

  const goals = await db.goal.findMany({
    select: { id: true, userId: true },
    where: {
      kind: { not: "explain" },
      plan: { id: { in: [...planIds] } },
      sets: { none: {} },
      status: "active",
    },
  });

  for (const goal of goals) {
    // oxlint-disable-next-line no-await-in-loop -- Each goal's ask is written in turn on the transaction's one connection.
    await oweGoalLessons({ db, goalId: goal.id, userId: goal.userId });
  }
}
