import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

export function findFinishedPronunciationRound({
  roundId,
  tx = prisma,
  userId,
}: {
  roundId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  return tx.learningEvent.findFirst({
    where: { contentIds: { equals: roundId, path: ["pronunciationRoundId"] }, userId },
  });
}
