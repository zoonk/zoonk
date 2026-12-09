import "server-only";
import { type Milestone, type TransactionClient, prisma } from "@zoonk/db";
import { CHALLENGE_WIN_PREFIX } from "../milestone-rules";

const challengeWinFilter = { key: { startsWith: CHALLENGE_WIN_PREFIX }, kind: "badge" } as const;

export function countChallengeWins(
  userId: string,
  tx: TransactionClient = prisma,
  through?: Pick<Milestone, "earnedAt" | "id">,
): Promise<number> {
  return tx.milestone.count({
    where: {
      ...challengeWinFilter,
      ...(through && {
        OR: [
          { earnedAt: { lt: through.earnedAt } },
          { earnedAt: through.earnedAt, id: { lte: through.id } },
        ],
      }),
      userId,
    },
  });
}
