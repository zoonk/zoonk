import "server-only";
import { type LearnerSaying, type TransactionClient } from "@zoonk/db";
import { type SayingSource } from "@zoonk/db/enums";
import { MAX_SAYINGS } from "../saying-contract";

export async function hasSayingRoom(tx: TransactionClient, userId: string) {
  return (await tx.learnerSaying.count({ where: { removedAt: null, userId } })) < MAX_SAYINGS;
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

  if (text === null && saying.source === "buddy") {
    await tx.teachingChange.updateMany({
      data: { decidedAt: new Date(), status: "undone" },
      where: { sayingId: id, status: "applied", userId },
    });
  }

  return changed;
}
