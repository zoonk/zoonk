import "server-only";
import { type TransactionClient, db, jsonAt } from "@zoonk/db";

export function findFinishedPronunciationRound({
  roundId,
  tx = db,
  userId,
}: {
  roundId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  return tx.query.learningEvents
    .findFirst({
      where: { RAW: (row) => jsonAt(row.contentIds, ["pronunciationRoundId"]).eq(roundId), userId },
    })
    .then((row) => row ?? null);
}
