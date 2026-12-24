import "server-only";
import { type LearnerSaying, type TransactionClient, countRows, found } from "@zoonk/db";
import { type SayingSource } from "@zoonk/db/enums";
import { MAX_SAYINGS } from "../saying-contract";

export async function hasSayingRoom(tx: TransactionClient, userId: string) {
  return (
    (await countRows(tx.orm.public.LearnerSaying.where({ removedAt: null, userId }))) < MAX_SAYINGS
  );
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
  const saying = await tx.orm.public.LearnerSaying.create({
    goalId,
    source,
    sourceRef,
    text,
    userId,
  });

  return saying;
}

/** Changes or removes one of the learner's current sayings; null when it isn't theirs or is gone. */
export async function changeSaying(
  tx: TransactionClient,
  { id, text, userId }: { id: string; text: string | null; userId: string },
): Promise<LearnerSaying | null> {
  const saying = await tx.orm.public.LearnerSaying.where({ id, removedAt: null, userId }).first();

  if (!saying) {
    return null;
  }

  if (saying.text === text) {
    return saying;
  }

  const changed = await found(
    tx.orm.public.LearnerSaying.where({ id }).updateAll(
      text === null ? { removedAt: new Date() } : { text },
    ),
  );

  if (text === null && saying.source === "buddy") {
    await tx.orm.public.TeachingChange.where({
      sayingId: id,
      status: "applied",
      userId,
    }).updateAndCount({ decidedAt: new Date(), status: "undone" });
  }

  return changed;
}
