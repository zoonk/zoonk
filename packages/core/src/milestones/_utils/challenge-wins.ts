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

/** Wins earned before `before`, such as by a week's end, so a past week shows the tier it had. */
export function countChallengeWinsBefore(userId: string, before: Date): Promise<number> {
  return prisma.milestone.count({
    where: { ...challengeWinFilter, earnedAt: { lt: before }, userId },
  });
}
