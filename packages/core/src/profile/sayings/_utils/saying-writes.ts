import "server-only";
import {
  type LearnerSaying,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { type SayingSource } from "@zoonk/db/enums";
import { MAX_SAYINGS } from "../saying-contract";

export async function hasSayingRoom(tx: TransactionClient, userId: string) {
  return (
    (await tx.$count(
      tables.learnerSayings,
      matching.learnerSayings({ removedAt: { isNull: true }, userId }),
    )) < MAX_SAYINGS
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
  const saying = foundRow(
    await tx
      .insert(tables.learnerSayings)
      .values({ goalId, source, sourceRef, text, userId })
      .returning(),
  );

  return saying;
}

/** Changes or removes one of the learner's current sayings; null when it isn't theirs or is gone. */
export async function changeSaying(
  tx: TransactionClient,
  { id, text, userId }: { id: string; text: string | null; userId: string },
): Promise<LearnerSaying | null> {
  const saying = await tx.query.learnerSayings.findFirst({
    where: { id, removedAt: { isNull: true }, userId },
  });

  if (!saying) {
    return null;
  }

  if (saying.text === text) {
    return saying;
  }

  const changed = foundRow(
    await tx
      .update(tables.learnerSayings)
      .set(text === null ? { removedAt: new Date() } : { text })
      .where(eq(tables.learnerSayings.id, id))
      .returning(),
  );

  if (text === null && saying.source === "buddy") {
    await tx
      .update(tables.teachingChanges)
      .set({ decidedAt: new Date(), status: "undone" })
      .where(matching.teachingChanges({ sayingId: id, status: "applied", userId }));
  }

  return changed;
}
