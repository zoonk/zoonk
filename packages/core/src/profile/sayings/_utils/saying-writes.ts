import "server-only";
import { type LearnerSaying, type TransactionClient } from "@zoonk/db";
import { type SayingSource } from "@zoonk/db/enums";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { CLEARED_SAYING_ORDER } from "../../lens/lesson-order-rules";

async function oweLensCompiles(
  tx: TransactionClient,
  { goalId, userId }: { goalId: string | null; userId: string },
): Promise<void> {
  const goals = goalId
    ? [{ id: goalId }]
    : await tx.goal.findMany({
        select: { id: true },
        where: { status: { not: "archived" }, userId },
      });

  await oweFollowUps({
    db: tx,
    followUps: goals.map(({ id }) => ({ input: { goalId: id }, kind: "compileGoalLens" as const })),
    userId,
  });
}

/** Call inside the write that decided it, with a `userId` and `goalId` that write already authorized. */
export async function writeSaying(
  tx: TransactionClient,
  {
    goalId,
    source,
    sourceRef = null,
    text,
    userId,
  }: {
    goalId: string | null;
    source: SayingSource;
    sourceRef?: string | null;
    text: string;
    userId: string;
  },
): Promise<LearnerSaying> {
  const saying = await tx.learnerSaying.create({
    data: { goalId, source, sourceRef, text, userId },
  });

  await oweLensCompiles(tx, { goalId, userId });
  return saying;
}

/** Changes or removes one of the learner's current sayings; null when it isn't theirs or is gone. */
export async function changeSaying(
  tx: TransactionClient,
  { id, text, userId }: { id: string; text: string | null; userId: string },
): Promise<LearnerSaying | null> {
  const saying = await tx.learnerSaying.findFirst({ where: { id, removedAt: null, userId } });

  if (!saying) {
    return null;
  }

  if (saying.text === text) {
    return saying;
  }

  const changed = await tx.learnerSaying.update({
    data: text === null ? { removedAt: new Date() } : { text },
    where: { id },
  });

  if (text === null) {
    await tx.goalLens.updateMany({
      data: CLEARED_SAYING_ORDER,
      where: { orderSayingId: id, userId },
    });
  }

  await oweLensCompiles(tx, { goalId: saying.goalId, userId });
  return changed;
}
