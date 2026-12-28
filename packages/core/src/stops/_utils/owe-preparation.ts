import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { followUpSchema } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { markLessonsAsked } from "../../lookahead/_utils/lessons-asked";
import { findCurrentBlock } from "./current-block";
import { type PathFacts } from "./path-facts";

export async function owePreparation(
  tx: TransactionClient,
  { facts, goal, now }: { facts: PathFacts; goal: Goal; now: Date },
): Promise<void> {
  const preparing = findCurrentBlock(facts).kind === "preparing";
  const lessonsAskedAt = preparing ? await markLessonsAsked(tx, { goalId: goal.id, now }) : null;

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" }],
    userId: goal.userId,
  });
}

/**
 * Asks for the goal's preparation, which writes ahead what its next lessons, fight and Review are
 * short of. One already owed may have read the goal before this write, so it's asked again, with
 * the lessons it was asked for.
 */
export async function oweAnotherPreparation(
  tx: TransactionClient,
  goal: Pick<Goal, "id" | "userId">,
): Promise<void> {
  const owed = await tx.query.followUps.findFirst({
    columns: { input: true, kind: true },
    where: { key: goal.id, kind: "prepareGoalLessons", userId: goal.userId },
  });

  const pending = followUpSchema.safeParse(owed).data;

  const lessonsAskedAt =
    pending?.kind === "prepareGoalLessons" ? pending.input.lessonsAskedAt : null;

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { goalId: goal.id, lessonsAskedAt }, kind: "prepareGoalLessons" }],
    userId: goal.userId,
  });
}
