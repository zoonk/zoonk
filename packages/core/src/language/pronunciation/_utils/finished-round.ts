import "server-only";
import { type TransactionClient, and, jsonAt, prisma } from "@zoonk/db";

export function findFinishedPronunciationRound({
  roundId,
  tx = prisma,
  userId,
}: {
  roundId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  return tx.orm.public.LearningEvent.where((row, tools) =>
    and(jsonAt(tools, row.contentIds, ["pronunciationRoundId"]).eq(roundId), row.userId.eq(userId)),
  ).first();
}
